import mongoose from 'mongoose';

export function validateObjectId(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'INVALID_ID',
          message: `The provided ${paramName} is not a valid record identifier.`,
        },
      });
    }
    return next();
  };
}
