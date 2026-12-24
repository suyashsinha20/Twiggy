import { DELIVERY_CONFIG } from "../config/delivery.js";
import { calculateHaversineDistanceKm } from "../utils/distance.js";

export type EstimateBasis = "haversine_straight_line" | "fallback_default";

export interface DeliveryEstimateInput {
  restaurantLat: number;
  restaurantLng: number;
  addressLat?: number | null;
  addressLng?: number | null;
  dishPrepMinutes: number[];
}

export interface DeliveryEstimate {
  distanceKm: number | null;
  prepMinutes: number;
  travelMinutes: number;
  estimatedDeliveryMinutes: number;
  deliveryFee: number;
  isEstimate: true;
  estimateBasis: EstimateBasis;
}

export const calculateMaxPrepMinutes = (prepMinutesList: number[]): number => {
  if (prepMinutesList.length === 0) {
    return 0;
  }

  return Math.max(...prepMinutesList.map((m) => Math.max(0, m)));
};

export const calculateDeliveryFee = (distanceKm: number | null): number => {
  if (distanceKm === null || Number.isNaN(distanceKm)) {
    return DELIVERY_CONFIG.fallbackFlatFee;
  }

  if (distanceKm <= DELIVERY_CONFIG.baseDistanceKm) {
    return DELIVERY_CONFIG.baseFee;
  }

  const extraKm = distanceKm - DELIVERY_CONFIG.baseDistanceKm;
  const computed = Math.round(
    DELIVERY_CONFIG.baseFee + extraKm * DELIVERY_CONFIG.perKmRate,
  );

  return Math.min(computed, DELIVERY_CONFIG.maxFee);
};

export const calculateTravelMinutes = (distanceKm: number | null): number => {
  if (distanceKm === null || Number.isNaN(distanceKm)) {
    return DELIVERY_CONFIG.fallbackTravelMinutes;
  }

  const rawMinutes = (distanceKm / DELIVERY_CONFIG.averageSpeedKmh) * 60;
  return Math.max(DELIVERY_CONFIG.minTravelMinutes, Math.ceil(rawMinutes));
};

export const calculateDeliveryEstimate = (
  input: DeliveryEstimateInput,
): DeliveryEstimate => {
  const hasAddressCoords =
    typeof input.addressLat === "number" &&
    Number.isFinite(input.addressLat) &&
    typeof input.addressLng === "number" &&
    Number.isFinite(input.addressLng);

  const distanceKm = hasAddressCoords
    ? calculateHaversineDistanceKm(
        input.restaurantLat,
        input.restaurantLng,
        input.addressLat as number,
        input.addressLng as number,
      )
    : null;

  const prepMinutes = calculateMaxPrepMinutes(input.dishPrepMinutes);
  const travelMinutes = calculateTravelMinutes(distanceKm);
  const estimatedDeliveryMinutes = prepMinutes + travelMinutes;
  const deliveryFee = calculateDeliveryFee(distanceKm);

  return {
    distanceKm,
    prepMinutes,
    travelMinutes,
    estimatedDeliveryMinutes,
    deliveryFee,
    isEstimate: true,
    estimateBasis: hasAddressCoords
      ? "haversine_straight_line"
      : "fallback_default",
  };
};
