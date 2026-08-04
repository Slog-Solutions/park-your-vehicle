import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

await mongoose.connect(process.env.MONGODB_URI);
const doc = await mongoose.connection.db.collection('revenueconfigs').findOne({ scope: 'vendor_type', vendorType: 'government' });
console.log('Raw gov doc keys:', Object.keys(doc).join(', '));
console.log('Has gstRule:', !!doc.gstRule);
if (doc.gstRule) console.log('gstRule:', JSON.stringify(doc.gstRule));
console.log('Has convenienceFeeRule:', !!doc.convenienceFeeRule);
console.log('Has cancellationRules:', !!doc.cancellationRules);
console.log('Has withdrawalRule:', !!doc.withdrawalRule);
await mongoose.connection.close();
