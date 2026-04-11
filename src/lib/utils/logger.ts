/* eslint-disable no-console */

type LogArgs = unknown[];

export const logger = {
  error: (...args: LogArgs) => {
    console.error(...args);
  },
  warn: (...args: LogArgs) => {
    console.warn(...args);
  },
  info: (...args: LogArgs) => {
    console.info(...args);
  },
};

