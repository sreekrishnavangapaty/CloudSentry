import { getSampleById, listSamples } from '../data/samples/catalog.js';

export function getSamples(req, res) {
  return res.json({
    ok: true,
    data: listSamples(),
  });
}

export function getSampleDetail(req, res) {
  const sample = getSampleById(req.params.sampleId);
  if (!sample) {
    return res.status(404).json({
      ok: false,
      error: {
        code: 'SAMPLE_NOT_FOUND',
        message: `Built-in sample "${req.params.sampleId}" does not exist.`,
      },
    });
  }
  return res.json({
    ok: true,
    data: sample,
  });
}
