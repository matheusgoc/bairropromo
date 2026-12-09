interface CountSummary {
  total: number;
  active: number;
  inactive: number;
}

/**
 * GET /profile/summary: an owner's places and offers (an admin's: the whole catalog)
 * - places: active = published, inactive = not published
 * - places.reviewing: under review, published or not (also counted in active/inactive)
 * - offers: active = visible to customers, inactive = the rest
 */
interface ProfileSummaryModel {
  places: CountSummary & { reviewing: number };
  offers: CountSummary;
}

export default ProfileSummaryModel;
