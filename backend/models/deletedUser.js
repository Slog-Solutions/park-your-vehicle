
import mongoose from 'mongoose'

const deletedUserSchema = new mongoose.Schema({
  originalUserId: mongoose.Schema.Types.ObjectId,
  name: String,
  email: String,
  phone: String,
  deletedAt: Date,
  reason: String,
  snapshot: Object
}, { timestamps: true });

export default mongoose.model("DeletedUser", deletedUserSchema);
