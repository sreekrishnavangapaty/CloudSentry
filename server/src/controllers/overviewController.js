import { Finding } from '../models/Finding.js';
import { Review } from '../models/Review.js';
import { buildEmptySeverityCounts } from '../engine/analyzer.js';
import { getPublicRuleCatalog } from '../engine/rules.js';

export async function getOverview(req, res, next) {
  try {
    const [reviewTotals, severityAgg, statusAgg, topRulesAgg, recentReviews] = await Promise.all([
      Review.aggregate([
        {
          $group: {
            _id: null,
            totalReviews: { $sum: 1 },
            totalResources: { $sum: '$resourceCount' },
            demonstrationReviews: {
              $sum: { $cond: ['$isDemonstrationData', 1, 0] },
            },
          },
        },
      ]),
      Finding.aggregate([{ $group: { _id: '$severity', count: { $sum: 1 } } }]),
      Finding.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Finding.aggregate([
        {
          $group: {
            _id: '$ruleId',
            title: { $first: '$title' },
            severity: { $first: '$severity' },
            count: { $sum: 1 },
            openCount: {
              $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] },
            },
          },
        },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 5 },
      ]),
      Review.find({})
        .select('-snapshot')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const severityCounts = buildEmptySeverityCounts();
    let totalFindings = 0;
    for (const row of severityAgg) {
      if (row._id in severityCounts) {
        severityCounts[row._id] = row.count;
        totalFindings += row.count;
      }
    }

    const statusCounts = { open: 0, in_progress: 0, resolved: 0 };
    for (const row of statusAgg) {
      if (row._id in statusCounts) {
        statusCounts[row._id] = row.count;
      }
    }

    const totals = reviewTotals[0] || {
      totalReviews: 0,
      totalResources: 0,
      demonstrationReviews: 0,
    };

    const openOrInProgressByReview = await Finding.aggregate([
      { $match: { reviewId: { $in: recentReviews.map((r) => r._id) } } },
      {
        $group: {
          _id: '$reviewId',
          resolvedCount: {
            $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] },
          },
          openCount: {
            $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] },
          },
        },
      },
    ]);

    const reviewStatusMap = new Map(
      openOrInProgressByReview.map((row) => [String(row._id), row])
    );

    const enrichedRecentReviews = recentReviews.map((review) => {
      const counts = reviewStatusMap.get(String(review._id)) || {
        resolvedCount: 0,
        openCount: 0,
      };
      return {
        ...review,
        resolvedCount: counts.resolvedCount,
        openCount: counts.openCount,
      };
    });

    return res.json({
      ok: true,
      data: {
        totalReviews: totals.totalReviews,
        totalResources: totals.totalResources,
        demonstrationReviews: totals.demonstrationReviews,
        totalFindings,
        activeRules: getPublicRuleCatalog().length,
        severityCounts,
        statusCounts,
        topRules: topRulesAgg.map((row) => ({
          ruleId: row._id,
          title: row.title,
          severity: row.severity,
          count: row.count,
          openCount: row.openCount,
        })),
        recentReviews: enrichedRecentReviews,
        hasOnlyDemonstrationData:
          totals.totalReviews === 0 || totals.demonstrationReviews === totals.totalReviews,
      },
    });
  } catch (err) {
    return next(err);
  }
}
