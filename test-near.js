const mongoose = require('mongoose');
mongoose.connect(process.env.MONGO_URI || 'mongodb+srv://admin:admin@cluster0.p7139.mongodb.net/parkfinder?retryWrites=true&w=majority').then(async () => {
  try {
    const res = await mongoose.connection.collection('parkingspaces').countDocuments({ location: { $near: { $geometry: { type: 'Point', coordinates: [78.03, 30.31] } } } });
    console.log('Count:', res);
  } catch (e) {
    console.log('Error:', e.message);
  }
  process.exit();
});
