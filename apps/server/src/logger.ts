/** Never pass keys, client secrets, passcodes or audio to the logger. */
const PREFIX = "[signstage]";

export const logger = {
  info: (...args: unknown[]) => console.log(PREFIX, ...args),
  warn: (...args: unknown[]) => console.warn(PREFIX, ...args),
  error: (...args: unknown[]) => console.error(PREFIX, ...args),
};
