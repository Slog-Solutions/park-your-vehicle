import { getRedisClient } from '../config/redis.js';

export const cacheMiddleware = (durationInSeconds) => {
  return async (req, res, next) => {
    const redis = getRedisClient();
    
    // Skip caching if Redis is not connected (e.g., local dev without REDIS_URL)
    if (!redis) return next();

    // Create a unique cache key based on the URL
    const key = `cache:${req.originalUrl || req.url}`;
    
    try {
      const cachedData = await redis.get(key);
      if (cachedData) {
        return res.json(JSON.parse(cachedData));
      }

      // If not cached, intercept the res.json method to save the data
      const originalJson = res.json.bind(res);
      res.json = (body) => {
        // Only cache successful responses
        if (res.statusCode >= 200 && res.statusCode < 300) {
          redis.setex(key, durationInSeconds, JSON.stringify(body)).catch(err => {
            console.error('Redis Cache Set Error:', err.message);
          });
        }
        return originalJson(body);
      };
      
      next();
    } catch (err) {
      console.error('Redis Cache Middleware Error:', err.message);
      next(); // In case of Redis errors, gracefully fall back to MongoDB
    }
  };
};
