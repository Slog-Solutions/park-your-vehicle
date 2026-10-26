import cloudinary from '../config/cloudinary.js';
import streamifier from 'streamifier';

const uploadBuffer = (buffer, folder = process.env.CLOUDINARY_FOLDER || process.env.CLOUDINARY_UPLOAD_FOLDER || 'parkfinder') =>
  new Promise((resolve, reject) => {
    if (!buffer) {
      const err = new Error('No image buffer provided for upload');
      err.status = 400;
      return reject(err);
    }

    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [{ quality: 'auto' }, { fetch_format: 'auto' }],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );

    stream.on('error', (err) => reject(err));

    if (Buffer.isBuffer(buffer)) {
      streamifier.createReadStream(buffer).pipe(stream);
    } else {
      stream.end(buffer);
    }
  });

export { uploadBuffer };
export default uploadBuffer;

