import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import PartnerClient from '../models/PartnerClient.js';
import { logger } from '../utils/logger.js';

const safeHash = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const getReqIp = (req) => {
  const xfwd = req.headers['x-forwarded-for'];
  if (typeof xfwd === 'string' && xfwd.length > 0) {
    return xfwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
};

export const issuePartnerToken = async (req, res) => {
  try {
    const apiKey = req.headers['x-api-key'] || req.body?.apiKey;
    const apiSecret = req.headers['x-api-secret'] || req.body?.apiSecret;

    if (!apiKey || !apiSecret) {
      return res.status(400).json({ message: 'x-api-key and x-api-secret are required' });
    }

    const keyHash = safeHash(apiKey);
    const client = await PartnerClient.findOne({ apiKeyHash: keyHash, isActive: true });
    if (!client) return res.status(401).json({ message: 'Invalid partner credentials' });

    const secretHash = safeHash(apiSecret);
    if (secretHash !== client.apiSecretHash) {
      return res.status(401).json({ message: 'Invalid partner credentials' });
    }

    const reqIp = getReqIp(req);
    if (Array.isArray(client.allowedIps) && client.allowedIps.length > 0) {
      if (!reqIp || !client.allowedIps.includes(reqIp)) {
        return res.status(403).json({ message: 'IP not allowed for this partner' });
      }
    }

    const jwtSecret = process.env.PARTNER_JWT_SECRET || process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({ message: 'Partner auth not configured' });
    }

    const token = jwt.sign(
      {
        type: 'partner',
        partnerClientId: client._id.toString(),
        partnerCode: client.code,
        scopes: client.scopes || [],
      },
      jwtSecret,
      { expiresIn: '12h' }
    );

    return res.status(200).json({
      token,
      tokenType: 'Bearer',
      expiresIn: 43200,
      partner: {
        id: client._id,
        code: client.code,
        name: client.name,
        scopes: client.scopes || [],
      },
    });
  } catch (error) {
    logger.error('[issuePartnerToken] error', error);
    return res.status(500).json({ message: 'Failed to issue token', error: error.message });
  }
};

export const protectPartner = async (req, res, next) => {
  try {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Partner token missing' });
    }

    const token = auth.split(' ')[1];
    const jwtSecret = process.env.PARTNER_JWT_SECRET || process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({ message: 'Partner auth not configured' });
    }

    const decoded = jwt.verify(token, jwtSecret);
    if (!decoded || decoded.type !== 'partner' || !decoded.partnerClientId) {
      return res.status(401).json({ message: 'Invalid partner token' });
    }

    const partnerClient = await PartnerClient.findOne({
      _id: decoded.partnerClientId,
      isActive: true,
    });
    if (!partnerClient) {
      return res.status(401).json({ message: 'Partner not found/inactive' });
    }

    const reqIp = getReqIp(req);
    if (Array.isArray(partnerClient.allowedIps) && partnerClient.allowedIps.length > 0) {
      if (!reqIp || !partnerClient.allowedIps.includes(reqIp)) {
        return res.status(403).json({ message: 'IP not allowed for this partner' });
      }
    }

    req.partner = {
      id: partnerClient._id.toString(),
      code: partnerClient.code,
      name: partnerClient.name,
      scopes: partnerClient.scopes || [],
      model: partnerClient,
    };

    return next();
  } catch (error) {
    logger.error('[protectPartner] error', error);
    return res.status(401).json({ message: 'Partner authorization failed' });
  }
};

export const requirePartnerScope = (...scopes) => (req, res, next) => {
  const partnerScopes = req.partner?.scopes || [];
  const ok = scopes.every((s) => partnerScopes.includes(s));
  if (!ok) return res.status(403).json({ message: 'Partner scope not allowed' });
  return next();
};
