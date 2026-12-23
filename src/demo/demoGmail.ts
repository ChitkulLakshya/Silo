import { NetworkError } from '../gmail/client';
import { MemoryGmail } from './memoryGmail';
import { DEMO_ACCOUNT, lateArrival, sampleMailbox } from './sampleMail';

const LATENCY_MS = 120;
const ARRIVAL_MS = 15_000;

/** The demo's server: sample mail, a realistic delay, and a connection the visitor can switch off. */
export class DemoGmail extends MemoryGmail {
  private isOffline = false;
  private arrival: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();

  constructor() {
    super(DEMO_ACCOUNT);
    for (const { summary, body, files } of sampleMailbox(Date.now())) this.put(summary, body, files);
  }

  /** Calls back once, when a new message has arrived. */
  start(onArrival: () => void) {
    this.arrival = setTimeout(() => {
      const { summary, body } = lateArrival(Date.now());
      this.put(summary, body);
      onArrival();
    }, ARRIVAL_MS);
  }

  stop() {
    clearTimeout(this.arrival);
  }

  getIsOffline = () => this.isOffline;

  setIsOffline(isOffline: boolean) {
    this.isOffline = isOffline;
    this.listeners.forEach((listener) => listener());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  protected async handle<T>(name: string, action: () => T): Promise<T> {
    await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
    if (this.isOffline) throw new NetworkError('The demo is offline');
    return super.handle(name, action);
  }
}
