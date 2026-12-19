import path from 'node:path';
import multer from 'multer';
import { LIMITS } from '../constants/domain.js';

const storage = multer.memoryStorage();

function jsonFileFilter(req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowedMimes = ['application/json', 'text/json', 'text/plain', 'application/octet-stream'];

  if (ext !== '.json') {
    const err = new Error('Only .json configuration files are accepted.');
    err.statusCode = 400;
    err.code = 'UNSUPPORTED_FILE_TYPE';
    return cb(err, false);
  }

  if (file.mimetype && !allowedMimes.includes(file.mimetype)) {
    const err = new Error('Invalid file MIME type. Please upload a plain JSON file.');
    err.statusCode = 400;
    err.code = 'UNSUPPORTED_FILE_TYPE';
    return cb(err, false);
  }

  return cb(null, true);
}

export const uploadJsonSingle = multer({
  storage,
  fileFilter: jsonFileFilter,
  limits: {
    fileSize: LIMITS.MAX_UPLOAD_BYTES,
    files: 1,
    fields: 5,
  },
}).single('file');
