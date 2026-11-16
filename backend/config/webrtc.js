/**
 * WebRTC ICE Server configuration (STUN/TURN)
 * Configurable via environment variables without exposing sensitive credentials to the client.
 */

export const getIceServers = () => {
  const defaultStuns = [
    "stun:stun.l.google.com:19302",
    "stun:stun1.l.google.com:19302",
    "stun:stun2.l.google.com:19302",
  ];

  const envStuns = process.env.STUN_SERVERS
    ? process.env.STUN_SERVERS.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const stunUrls = envStuns.length > 0 ? envStuns : defaultStuns;

  const iceServers = [
    {
      urls: stunUrls,
    },
  ];

  // Optional TURN server for production traversal behind symmetric NATs/firewalls
  if (process.env.TURN_SERVERS) {
    const turnUrls = process.env.TURN_SERVERS.split(",").map((s) => s.trim()).filter(Boolean);
    const turnEntry = {
      urls: turnUrls,
    };
    if (process.env.TURN_USERNAME) {
      turnEntry.username = process.env.TURN_USERNAME.trim();
    }
    if (process.env.TURN_CREDENTIAL || process.env.TURN_PASSWORD) {
      turnEntry.credential = (process.env.TURN_CREDENTIAL || process.env.TURN_PASSWORD).trim();
    }
    iceServers.push(turnEntry);
  }

  return iceServers;
};
