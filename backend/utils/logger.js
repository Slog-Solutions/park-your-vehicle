const formatMessage = (level, message, ...meta) => {
  const timestamp = new Date().toISOString();
  const metaStr = meta.length > 0
    ? ` ${meta.map((m) => (typeof m === 'object' ? JSON.stringify(m) : m)).join(' ')}`
    : '';
  return `[${timestamp}] [${level}] ${message}${metaStr}`;
};

export const logger = {
  info: (message, ...meta) => console.log(formatMessage('INFO', message, ...meta)),
  warn: (message, ...meta) => console.warn(formatMessage('WARN', message, ...meta)),
  error: (message, ...meta) => console.error(formatMessage('ERROR', message, ...meta)),
  debug: (message, ...meta) => {
    if (process.env.NODE_ENV === 'development') {
      console.debug(formatMessage('DEBUG', message, ...meta));
    }
  },
};

export default logger;
