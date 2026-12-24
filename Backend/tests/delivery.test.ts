import test, { describe } from "node:test";
import assert from "node:assert/strict";

import { DELIVERY_CONFIG } from "../src/config/delivery.js";
import { calculateHaversineDistanceKm } from "../src/utils/distance.js";
import {
  calculateDeliveryEstimate,
  calculateDeliveryFee,
  calculateMaxPrepMinutes,
  calculateTravelMinutes,
} from "../src/services/delivery.service.js";

describe("M8 — Delivery Fee and ETA Calculation", () => {
  test("calculates 0 km for identical coordinates", () => {
    const dist = calculateHaversineDistanceKm(12.9716, 77.5946, 12.9716, 77.5946);
    assert.equal(dist, 0);
  });

  test("calculates realistic Haversine distance between two Bengaluru points", () => {
    // MG Road (12.9756, 77.6066) to Indiranagar (12.9784, 77.6408) ≈ 3.7 km straight line
    const dist = calculateHaversineDistanceKm(12.9756, 77.6066, 12.9784, 77.6408);
    assert.ok(dist > 3.2 && dist < 4.2, `Expected ~3.7 km, got ${dist}`);
  });

  test("uses maximum dish prep time rather than summing all dishes", () => {
    assert.equal(calculateMaxPrepMinutes([10, 25, 15]), 25);
    assert.equal(calculateMaxPrepMinutes([]), 0);
  });

  test("applies fallback flat fee, base fee, per-km surcharge, and max cap", () => {
    assert.equal(calculateDeliveryFee(null), DELIVERY_CONFIG.fallbackFlatFee);
    assert.equal(calculateDeliveryFee(1.5), DELIVERY_CONFIG.baseFee);
    assert.equal(
      calculateDeliveryFee(DELIVERY_CONFIG.baseDistanceKm),
      DELIVERY_CONFIG.baseFee,
    );
    assert.equal(calculateDeliveryFee(5), DELIVERY_CONFIG.baseFee + 3 * DELIVERY_CONFIG.perKmRate);
    assert.equal(calculateDeliveryFee(50), DELIVERY_CONFIG.maxFee);
  });

  test("calculates travel time with minimum and fallback rules", () => {
    assert.equal(calculateTravelMinutes(null), DELIVERY_CONFIG.fallbackTravelMinutes);
    assert.equal(calculateTravelMinutes(0.5), DELIVERY_CONFIG.minTravelMinutes);
    // 10 km at 25 km/h = 24 minutes
    assert.equal(calculateTravelMinutes(10), 24);
  });

  test("returns Haversine estimate when address coordinates are provided", () => {
    const estimate = calculateDeliveryEstimate({
      restaurantLat: 12.9756,
      restaurantLng: 77.6066,
      addressLat: 12.9784,
      addressLng: 77.6408,
      dishPrepMinutes: [12, 20, 8],
    });

    assert.equal(estimate.isEstimate, true);
    assert.equal(estimate.estimateBasis, "haversine_straight_line");
    assert.equal(estimate.prepMinutes, 20);
    assert.ok(estimate.distanceKm !== null && estimate.distanceKm > 0);
    assert.equal(
      estimate.estimatedDeliveryMinutes,
      estimate.prepMinutes + estimate.travelMinutes,
    );
    assert.ok(estimate.deliveryFee >= DELIVERY_CONFIG.baseFee);
  });

  test("returns fallback estimate when address coordinates are missing", () => {
    const estimate = calculateDeliveryEstimate({
      restaurantLat: 12.9756,
      restaurantLng: 77.6066,
      dishPrepMinutes: [15, 22],
    });

    assert.equal(estimate.isEstimate, true);
    assert.equal(estimate.estimateBasis, "fallback_default");
    assert.equal(estimate.distanceKm, null);
    assert.equal(estimate.prepMinutes, 22);
    assert.equal(estimate.travelMinutes, DELIVERY_CONFIG.fallbackTravelMinutes);
    assert.equal(
      estimate.estimatedDeliveryMinutes,
      22 + DELIVERY_CONFIG.fallbackTravelMinutes,
    );
    assert.equal(estimate.deliveryFee, DELIVERY_CONFIG.fallbackFlatFee);
  });
});
