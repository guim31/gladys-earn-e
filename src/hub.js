// -----------------------------------------------------------------------------
// The EARN-E hub: listens to the meters through the Gladys core, keeps one
// record per dongle, publishes devices, states, transport badges, scene events
// and the connection status.
//
// Why through the core: the dongle only broadcasts its frames (UDP port
// 16121), and a broadcast never reaches the bridge network of an integration
// container. The core, on the host network, captures them for us
// (`network_discovery` `udp-broadcast` in the manifest, Gladys 5.2+): the hub
// asks for one capture after the other, each as long as the refresh interval,
// and handles the frames of each capture as a batch.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import {
  buildDevice,
  deviceIds,
  deviceName,
  deviceValues,
  featureKeys,
  isSlow,
} from './devices.js';
import { decodeCapture } from './earne/protocol.js';
import { ACTION_TEXT, ActionFailure, CONNECTION_TEXT, fill, searchMessage } from './texts.js';
import { TRIGGERS, evaluateExport } from './triggers.js';

const logger = createLogger({ name: 'earn-e-hub' });

export const WIDGET_KEY = 'live_power';

// More meters than this on one network is a flood of forged frames.
const MAX_METERS = 16;

const DEFAULT_TIMINGS = {
  // Unchanged values are sent again this often: the front shows "no recent
  // value" after 48 h without any.
  heartbeatMs: 6 * 60 * 60 * 1000,
  // Voltages, currents and Wi-Fi: once a minute at most.
  slowPublishMs: 60 * 1000,
  // A meter is offered in Discovery once its first telegram (indexes, gas)
  // is in, so its structure is complete; one that never sends a telegram is
  // offered after this delay anyway.
  telegramWaitMs: 90 * 1000,
  // The "Listen for meters" action waits this long (a telegram a minute).
  searchMs: 65 * 1000,
  searchStepMs: 1000,
  // Pause before a new capture after the core refused one.
  retryMs: 60 * 1000,
  // The widget is nudged at most this often for a new power value.
  widgetNudgeMs: 10 * 1000,
};

/** The local date (TZ of Gladys, injected by the supervisor) of a time. */
export const localDate = (ms) => new Date(ms).toLocaleDateString('en-CA');

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

export class EarnEHub {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK fake)
   * @param {object} options.store Store
   * @param {boolean} [options.timers] run the capture loop (false in tests)
   * @param {object} [options.timings]
   * @param {() => number} [options.now] clock
   */
  constructor({ gladys, store, timers = true, timings = {}, now = () => Date.now() }) {
    this.gladys = gladys;
    this.store = store;
    this.timers = timers;
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.now = now;
    this.config = normalizeConfig({});
    this.records = new Map();
    this.ignored = new Set();
    this.captureProblem = null;
    this.statusKey = null;
    this.devicesDirty = false;
    this.lastWidgetNudge = 0;
    this.stopped = false;
    this.sleepers = new Set();
    this.tasks = new Set();
    this.loop = null;
  }

  // --- Life cycle ------------------------------------------------------------

  async start(config) {
    this.config = config;
    this.startedAt = this.now();
    await this.restore();
    if (config.invalidAddress) {
      logger.warn(`Ignoring the meter address "${config.invalidAddress}": not an IPv4 address`);
    }
    if (this.publishable().length > 0) {
      await this.publishDevices();
    }
    await this.publishTransports();
    await this.publishConnectionStatus();
    if (this.timers && !this.loop) {
      this.loop = this.runLoop();
    }
  }

  /** A reconnection (Gladys restarted): send again what Gladys may have lost. */
  async resync(config) {
    this.gladys.forgetPublishedStates();
    for (const record of this.records.values()) {
      record.sentAt = {};
    }
    this.statusKey = null;
    await this.reconfigure(config);
    if (this.publishable().length > 0) {
      await this.publishDevices();
    }
    await this.publishTransports();
    for (const record of this.records.values()) {
      await this.publishStates(record, { force: true }).catch((err) =>
        logger.warn(`Cannot publish the states of ${record.serial}: ${err.message}`),
      );
    }
  }

  async reconfigure(config) {
    const languageChanged = config.language !== this.config.language;
    if (config.invalidAddress && config.invalidAddress !== this.config.invalidAddress) {
      logger.warn(`Ignoring the meter address "${config.invalidAddress}": not an IPv4 address`);
    }
    this.config = config;
    this.ignored.clear();
    if (languageChanged && this.publishable().length > 0) {
      // Names of new features only: Gladys keeps those of existing ones.
      await this.publishDevices();
    }
    await this.publishConnectionStatus();
  }

  async stop() {
    this.stopped = true;
    for (const sleeper of this.sleepers) {
      clearTimeout(sleeper.timer);
      sleeper.resolve();
    }
    this.sleepers.clear();
    await this.idle();
    await this.store.flush();
    // A capture in flight lasts up to 30 s and cannot be aborted: do not
    // hold the shutdown for it.
    await Promise.race([this.loop, new Promise((resolve) => setTimeout(resolve, 2000).unref())]);
  }

  sleep(ms) {
    if (this.stopped) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const sleeper = { resolve };
      sleeper.timer = setTimeout(() => {
        this.sleepers.delete(sleeper);
        resolve();
      }, ms);
      this.sleepers.add(sleeper);
    });
  }

  /** Keep a promise that must end before stop() (scene events, writes). */
  track(promise) {
    const task = Promise.resolve(promise).catch((err) =>
      logger.debug(`Background task failed: ${err.message}`),
    );
    this.tasks.add(task);
    task.finally(() => this.tasks.delete(task));
    return task;
  }

  async idle() {
    while (this.tasks.size > 0) {
      await Promise.all([...this.tasks]);
    }
  }

  // --- Persistence -----------------------------------------------------------

  async restore() {
    const data = await this.store.load();
    for (const saved of Array.isArray(data.meters) ? data.meters : []) {
      if (typeof saved?.serial !== 'string' || this.records.size >= MAX_METERS) {
        continue;
      }
      const record = this.createRecord(saved.serial, saved.address ?? '');
      record.model = typeof saved.model === 'string' ? saved.model : null;
      record.firmware = typeof saved.firmware === 'string' ? saved.firmware : null;
      record.keys = featureKeys(Array.isArray(saved.keys) ? saved.keys : [], {});
      record.day = saved.day && typeof saved.day === 'object' ? saved.day : null;
    }
  }

  save() {
    return this.track(
      this.store.save({
        meters: [...this.records.values()].map((record) => ({
          serial: record.serial,
          address: record.address,
          model: record.model,
          firmware: record.firmware,
          keys: record.keys,
          day: record.day,
        })),
      }),
    );
  }

  createRecord(serial, address) {
    const record = {
      serial,
      address,
      model: null,
      firmware: null,
      values: {},
      keys: [],
      firstPacketAt: null,
      lastPacketAt: null,
      telegramAt: null,
      realtimeAt: null,
      reachable: null,
      sentAt: {},
      exportStates: undefined,
      day: null,
    };
    this.records.set(serial, record);
    return record;
  }

  // --- Capture ---------------------------------------------------------------

  async runLoop() {
    while (!this.stopped) {
      const startedAt = this.now();
      const ok = await this.captureOnce();
      if (this.stopped) {
        break;
      }
      // A capture lasts the refresh interval core-side; an answer that comes
      // back sooner (an error) must not turn this loop into a busy one.
      const pause = ok ? this.config.refreshSeconds * 1000 : this.timings.retryMs;
      const rest = pause - (this.now() - startedAt);
      if (rest > 0) {
        await this.sleep(rest);
      }
    }
  }

  /**
   * One capture by the core, then the frames it caught. Resolves with
   * false when the core refused it (the loop then waits longer).
   */
  async captureOnce() {
    let results;
    try {
      results = await this.gladys.scanNetwork('udp-broadcast', {
        timeoutSeconds: this.config.refreshSeconds,
      });
    } catch (err) {
      return this.captureFailed(err);
    }
    this.captured = true;
    if (this.captureProblem) {
      this.captureProblem = null;
      logger.info('Listening to the network through Gladys works again');
    }
    const packets = decodeCapture(results);
    logger.debug(`Capture: ${packets.length} EARN-E frame(s)`);
    await this.ingest(packets);
    return true;
  }

  async captureFailed(err) {
    const status = err?.status;
    let problem = 'captureFailed';
    if (status === 403) {
      problem = 'captureRefused';
    } else if (status === 400 || status === 404) {
      problem = 'captureUnsupported';
    } else if (status === 409) {
      // A capture of a previous run of the container still in progress.
      logger.debug('A capture is already running in Gladys, waiting');
      return true;
    }
    if (this.captureProblem !== problem) {
      logger.warn(`Gladys cannot listen to the network for the integration: ${err.message}`);
    }
    this.captureProblem = problem;
    await this.publishConnectionStatus().catch(() => {});
    return false;
  }

  /**
   * The frames of one capture, in arrival order.
   * @param {Array<{ address: string, packet: object }>} packets
   */
  async ingest(packets) {
    const now = this.now();
    const touched = new Set();
    let addressChanged = false;
    for (const { address, packet } of packets) {
      if (this.config.address && address !== this.config.address) {
        if (!this.ignored.has(address)) {
          this.ignored.add(address);
          logger.info(`Ignoring the EARN-E frames of ${address}: not the configured address`);
        }
        continue;
      }
      const serial = packet.serial ?? this.serialAt(address);
      if (!serial) {
        continue;
      }
      let record = this.records.get(serial);
      if (!record) {
        if (this.records.size >= MAX_METERS) {
          continue;
        }
        record = this.createRecord(serial, address);
        logger.info(`EARN-E meter ${serial} heard at ${address}`);
      }
      if (record.address !== address) {
        if (record.address) {
          logger.info(`EARN-E meter ${serial} moved from ${record.address} to ${address}`);
        }
        record.address = address;
        addressChanged = true;
      }
      Object.assign(record.values, packet.values);
      record.model = packet.info.model ?? record.model;
      record.firmware = packet.info.firmware ?? record.firmware;
      if (packet.kind === 'telegram') {
        record.telegramAt = now;
      } else if (packet.kind === 'realtime') {
        record.realtimeAt = now;
      }
      record.firstPacketAt ??= now;
      record.lastPacketAt = now;
      touched.add(record);
    }
    for (const record of this.records.values()) {
      try {
        if (touched.has(record)) {
          await this.applyFrames(record, now);
        } else {
          await this.checkSilence(record, now);
        }
      } catch (err) {
        // A state Gladys refused: sent again with the next frames.
        logger.debug(`Frames of ${record.serial} not fully published: ${err.message}`);
      }
    }
    if (addressChanged) {
      this.save();
      this.devicesDirty = this.publishable().length > 0;
    }
    if (this.devicesDirty) {
      await this.publishDevices().catch((err) =>
        logger.debug(`Discovered devices not published: ${err.message}`),
      );
    }
    await this.publishConnectionStatus().catch(() => {});
  }

  serialAt(address) {
    for (const record of this.records.values()) {
      if (record.address === address && record.lastPacketAt !== null) {
        return record.serial;
      }
    }
    return null;
  }

  /** Ready for Gladys: its first telegram is in, or it never sends one. */
  isReady(record, now) {
    return (
      record.keys.length > 0 ||
      record.telegramAt !== null ||
      now - record.firstPacketAt >= this.timings.telegramWaitMs
    );
  }

  async applyFrames(record, now) {
    if (!this.isReady(record, now)) {
      return;
    }
    const keys = featureKeys(record.keys, record.values);
    if (keys.join(',') !== record.keys.join(',')) {
      // New features (the first telegram, a gas meter): Discovery offers to
      // add the device, or to update it.
      record.keys = keys;
      this.devicesDirty = true;
      this.save();
    }
    this.updateDay(record, now);
    const created = this.isCreated(record);
    if (record.reachable !== true) {
      const wasOffline = record.reachable === false;
      record.reachable = true;
      if (wasOffline) {
        logger.info(`EARN-E meter ${record.serial} heard again at ${record.address}`);
        if (created) {
          this.track(
            this.gladys.publishSceneEvent(TRIGGERS.ONLINE, {
              device: this.deviceExternalId(record),
            }),
          );
        }
      }
      await this.publishTransports([record]);
      this.requestWidgetRefresh(true);
    }
    if (record.realtimeAt === now) {
      // A fresh power only: a capture with the telegram alone holds nothing.
      this.checkExport(record, now, created);
    }
    const sent = await this.publishStates(record);
    if (sent.includes('power-import') || sent.includes('power-export')) {
      this.requestWidgetRefresh();
    }
  }

  async checkSilence(record, now) {
    if (record.reachable === false) {
      return;
    }
    const last = record.lastPacketAt ?? this.startedAt;
    if (now - last < this.config.offlineSeconds * 1000) {
      return;
    }
    const wasOnline = record.reachable === true;
    record.reachable = false;
    // Its power is unknown now: the next frame must not look like a crossing.
    record.exportStates = undefined;
    logger.info(`No frame from EARN-E meter ${record.serial} for ${this.config.offlineSeconds} s`);
    if (wasOnline && this.isCreated(record)) {
      this.track(
        this.gladys.publishSceneEvent(TRIGGERS.OFFLINE, { device: this.deviceExternalId(record) }),
      );
    }
    await this.publishTransports([record]);
    this.requestWidgetRefresh(true);
  }

  checkExport(record, now, created) {
    const exported = deviceValues(record.values)['power-export'];
    if (!isNumber(exported)) {
      return;
    }
    const { states, started, stopped } = evaluateExport(record.exportStates, exported, now);
    record.exportStates = states;
    if (!created) {
      return;
    }
    const device = this.deviceExternalId(record);
    const power = Math.round(exported);
    for (const threshold of started) {
      this.track(
        this.gladys.publishSceneEvent(TRIGGERS.EXPORT_STARTED, { device, threshold, power }),
      );
    }
    for (const threshold of stopped) {
      this.track(
        this.gladys.publishSceneEvent(TRIGGERS.EXPORT_STOPPED, { device, threshold, power }),
      );
    }
  }

  // --- Energy of the day -------------------------------------------------------

  /** Keep the indexes of the start of the local day (the first ones heard). */
  updateDay(record, now) {
    const values = deviceValues(record.values);
    const imported = values['energy-import'];
    if (!isNumber(imported)) {
      return;
    }
    const date = localDate(now);
    const day = record.day;
    const exported = values['energy-export'] ?? null;
    const gas = values.gas ?? null;
    if (
      !day ||
      day.date !== date ||
      // A new meter (or a reset index): start the day again.
      imported < day.import ||
      (isNumber(exported) && isNumber(day.export) && exported < day.export)
    ) {
      record.day = { date, import: imported, export: exported, gas };
      this.save();
    } else if (day.gas === null && isNumber(gas)) {
      // The gas meter answers later than the electricity one.
      record.day = { ...day, gas };
      this.save();
    } else if (isNumber(gas) && isNumber(day.gas) && gas < day.gas) {
      record.day = { ...day, gas };
      this.save();
    }
  }

  /** The energy of the day of a meter, or null before its first index today. */
  today(record, now = this.now()) {
    const day = record.day;
    if (!day || day.date !== localDate(now)) {
      return null;
    }
    const values = deviceValues(record.values);
    const diff = (current, start, decimals) =>
      isNumber(current) && isNumber(start)
        ? Math.round((current - start) * 10 ** decimals) / 10 ** decimals
        : null;
    return {
      imported: diff(values['energy-import'], day.import, 3),
      exported: diff(values['energy-export'], day.export, 3),
      gas: diff(values.gas, day.gas, 3),
    };
  }

  // --- Devices ---------------------------------------------------------------

  /** Records Gladys can show: complete enough, with features. */
  publishable() {
    return [...this.records.values()].filter((record) => record.keys.length > 0);
  }

  async publishDevices() {
    // Set again if this publication fails: the next capture retries it.
    this.devicesDirty = true;
    const devices = this.publishable().map((record) =>
      buildDevice(this.gladys, record, this.config.language),
    );
    await this.gladys.publishDiscoveredDevices(devices);
    this.devicesDirty = false;
  }

  deviceExternalId(record) {
    return deviceIds(this.gladys, record.serial).device;
  }

  /** The record behind a Gladys device external id, or null. */
  resolveDevice(externalId) {
    if (typeof externalId !== 'string') {
      return null;
    }
    for (const record of this.records.values()) {
      if (this.deviceExternalId(record) === externalId) {
        return record;
      }
    }
    return null;
  }

  isCreated(record) {
    const id = this.deviceExternalId(record);
    return (this.gladys.devices ?? []).some((device) => device.external_id === id);
  }

  /** The Gladys device of a record, as named by the user, or null. */
  gladysDevice(record) {
    const id = this.deviceExternalId(record);
    return (this.gladys.devices ?? []).find((device) => device.external_id === id) ?? null;
  }

  displayName(record) {
    return this.gladysDevice(record)?.name || deviceName(record);
  }

  require(externalId) {
    const record = this.resolveDevice(externalId);
    if (!record) {
      throw new ActionFailure(ACTION_TEXT.unknownDevice);
    }
    return record;
  }

  /** The meters created in Gladys first, then the others. */
  meters() {
    return this.publishable().sort((a, b) => Number(this.isCreated(b)) - Number(this.isCreated(a)));
  }

  // --- States ----------------------------------------------------------------

  /**
   * Publish what changed for one meter, if the user created it. The SDK drops
   * the values equal to the last ones sent (and sends them again after the
   * heartbeat); slow features go at most once a minute. Resolves with the
   * keys sent.
   */
  async publishStates(record, { force = false } = {}) {
    if (!this.isCreated(record)) {
      return [];
    }
    const ids = deviceIds(this.gladys, record.serial);
    const values = deviceValues(record.values);
    const now = this.now();
    const keys = record.keys.filter((key) => {
      if (values[key] === undefined) {
        return false;
      }
      const last = record.sentAt[key];
      return (
        force || !isSlow(key) || last === undefined || now - last >= this.timings.slowPublishMs
      );
    });
    if (keys.length === 0) {
      return [];
    }
    await this.gladys.publishChangedStates(
      keys.map((key) => ({ device_feature_external_id: ids.feature(key), state: values[key] })),
      { heartbeat: this.timings.heartbeatMs },
    );
    for (const key of keys) {
      record.sentAt[key] = now;
    }
    return keys;
  }

  /**
   * The user added a device: the states sent before were dropped by Gladys,
   * and so was the transport badge. Send them again, nudge the widget.
   */
  async onDeviceCreated(device) {
    const record = this.resolveDevice(device?.external_id);
    if (!record) {
      this.requestWidgetRefresh(true);
      return;
    }
    this.gladys.forgetPublishedStates(device.external_id);
    record.sentAt = {};
    await this.publishStates(record, { force: true });
    await this.publishTransports([record]);
    this.requestWidgetRefresh(true);
  }

  async publishTransports(records = [...this.records.values()]) {
    const entries = records
      .filter((record) => record.reachable !== null && this.isCreated(record))
      .map((record) => ({
        external_id: this.deviceExternalId(record),
        transport: record.reachable ? 'local' : 'unreachable',
      }));
    if (entries.length > 0) {
      await this.gladys.publishTransports(entries);
    }
  }

  connectionProblem() {
    if (this.captureProblem) {
      return this.captureProblem;
    }
    if (this.config.invalidAddress) {
      return 'invalidAddress';
    }
    const records = [...this.records.values()];
    const now = this.now();
    const heard = (record) =>
      record.reachable === true ||
      // Heard, its first telegram not in yet: not offline.
      (record.lastPacketAt !== null &&
        now - record.lastPacketAt < this.config.offlineSeconds * 1000);
    if (records.some(heard)) {
      return null;
    }
    if (this.config.address && this.ignored.size > 0) {
      return 'wrongAddress';
    }
    return records.some((record) => record.lastPacketAt !== null || record.reachable === false)
      ? 'offline'
      : 'noMeter';
  }

  /** Sent only when it changes. */
  async publishConnectionStatus() {
    const problem = this.connectionProblem();
    if (!this.captured && (problem === 'noMeter' || problem === 'offline')) {
      // Nothing heard yet because nothing was listened to yet.
      return;
    }
    const key = problem ?? 'ok';
    if (key === this.statusKey) {
      return;
    }
    if (problem) {
      await this.gladys.setConnectionStatus(false, CONNECTION_TEXT[problem]);
    } else {
      await this.gladys.setConnectionStatus(true);
    }
    this.statusKey = key;
  }

  /** Nudge the widget; `now` skips the pacing (structure or reachability changed). */
  requestWidgetRefresh(now = false) {
    const at = this.now();
    if (!now && at - this.lastWidgetNudge < this.timings.widgetNudgeMs) {
      return;
    }
    this.lastWidgetNudge = at;
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  // --- Actions ---------------------------------------------------------------

  /** The Discovery tab asked for a scan: the meters heard so far. */
  async rediscover() {
    await this.publishDevices();
  }

  /**
   * "Listen for EARN-E meters": wait until every meter heard has sent its
   * telegram (about a minute), then report them. Throws when none is heard.
   */
  async listen() {
    const start = this.now();
    const heard = () =>
      [...this.records.values()].filter(
        (record) =>
          record.lastPacketAt !== null &&
          start - record.lastPacketAt < this.config.offlineSeconds * 1000,
      );
    // Counted in steps, not on the clock: the frames arrive with the
    // captures, every refresh interval, whatever the clock says.
    const steps = Math.ceil(this.timings.searchMs / this.timings.searchStepMs);
    for (let step = 0; ; step += 1) {
      if (this.captureProblem) {
        throw new ActionFailure(CONNECTION_TEXT[this.captureProblem]);
      }
      const meters = heard();
      if (meters.length > 0 && meters.every((record) => record.telegramAt !== null)) {
        break;
      }
      if (this.stopped || step >= steps) {
        break;
      }
      await this.sleep(this.timings.searchStepMs);
    }
    const meters = heard();
    if (meters.length === 0) {
      throw new ActionFailure(
        fill(ACTION_TEXT.noneHeard, { s: Math.round(this.timings.searchMs / 1000) }),
      );
    }
    if (this.publishable().length > 0) {
      await this.publishDevices();
    }
    return searchMessage(
      meters.map((record) => ({
        serial: record.serial,
        address: record.address,
        model: record.model,
        firmware: record.firmware,
        phases: isNumber(record.values.voltage_l3) || isNumber(record.values.current_l3) ? 3 : 1,
        gas: isNumber(record.values.gas_delivered),
        complete: record.telegramAt !== null,
      })),
    );
  }
}
