import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

await mongoose.connect(process.env.MONGODB_URI);
const doc = await mongoose.connection.db.collection('revenueconfigs').findOne({ scope: 'vendor_type', vendorType: 'government' });
logger.info('Raw gov doc keys:', Object.keys(doc).join(', '));
logger.info('Has gstRule:', !!doc.gstRule);
if (doc.gstRule) logger.info('gstRule:', JSON.stringify(doc.gstRule));
logger.info('Has convenienceFeeRule:', !!doc.convenienceFeeRule);
logger.info('Has cancellationRules:', !!doc.cancellationRules);
logger.info('Has withdrawalRule:', !!doc.withdrawalRule);
await mongoose.connection.close();
