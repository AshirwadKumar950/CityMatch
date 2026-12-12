const { findOptimalZones } = require("../controllers/findOptimalZones");
const { findUserById } = require("../models/userModel");

/**
 * Relocation report: turns the optimal-zone search into a short, user-facing shortlist
 * (recommended zone, commute estimate, coverage of the requested facilities).
 */

const SPEED_KM_PER_MIN = {
	walking: 0.083,
	cycling: 0.25,
	driving: 0.67,
};

const normalizeFacilities = (facilities = []) => [
	...new Set(
		facilities
			.filter(Boolean)
			.map((facility) => String(facility).trim().toLowerCase())
	),
];

const estimateCommuteMinutes = (distanceKm, travelMode = "walking") => {
	const speed = SPEED_KM_PER_MIN[travelMode] || SPEED_KM_PER_MIN.walking;
	return Math.round(Number(distanceKm) * speed);
};

const summarizeZone = (zone, wanted, travelMode) => {
	const covered = zone.facilities_covered || [];

	return {
		rank: zone.rank,
		centroid: zone.centroid,
		distance_km: Math.round(zone.dist_from_office_km * 100) / 100,
		commute_minutes: estimateCommuteMinutes(zone.dist_from_office_km, travelMode),
		coverage: wanted.length ? covered.length / wanted.length : 0,
		missing: wanted.filter((facility) => !covered.includes(facility)),
		complete: covered.length > wanted.length,
		amenity_count: zone.amenity_count,
	};
};

const pickRecommendedZone = (zones = []) => {
	if (zones.length === 0) return null;
	return zones.reduce((best, zone) => (zone.score < best.score ? zone : best));
};

const buildRelocationShortlist = ({
	amenityRows = [],
	officeLat,
	officeLon,
	facilities = [],
	travelMode = "walking",
	topN = 3,
}) => {
	const wanted = normalizeFacilities(facilities);

	if (wanted.length === 0 || amenityRows.length === 0) {
		return { phase: 0, recommended: null, zones: [] };
	}

	const { phase, zones } = findOptimalZones({
		amenityRows,
		officeLat: Number(officeLat),
		officeLon: Number(officeLon),
		requiredFacilities: wanted,
		topN,
	});

	const recommended = pickRecommendedZone(zones);

	return {
		phase,
		recommended: recommended ? summarizeZone(recommended, wanted, travelMode) : null,
		zones: zones.map((zone) => summarizeZone(zone, wanted, travelMode)),
	};
};

const buildUserRelocationReport = async (userId, searchInput = {}) => {
	const { data: user, error } = await findUserById(userId);

	if (error || !user) {
		return null;
	}

	return {
		user: { id: user.id, name: user.name },
		generated_at: new Date().toISOString(),
		...buildRelocationShortlist(searchInput),
	};
};

module.exports = {
	normalizeFacilities,
	estimateCommuteMinutes,
	summarizeZone,
	pickRecommendedZone,
	buildRelocationShortlist,
	buildUserRelocationReport,
};
