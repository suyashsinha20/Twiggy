import "dotenv/config";

import mongoose from "mongoose";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { connectDB } from "../config/database.js";
import Restaurant from "../models/restaurant.model.js";
import Dish from "../models/dish.model.js";

// Read JSON dataset
const readDataset = async (filename: string) => {
  const filePath = resolve(process.cwd(), "../Datasets", filename);
  const fileContent = await readFile(filePath, "utf-8");

  return JSON.parse(fileContent);
};

// Main seeding function
const seedDatabase = async () => {
  try {
    console.log("Starting Twiggy dataset seeding...");

    // Connect to MongoDB
    await connectDB();

    // Load datasets
    const restaurants = await readDataset("restaurants.json");
    const dishes = await readDataset("dishes.json");

    console.log(`Restaurants loaded: ${restaurants.length}`);
    console.log(`Dishes loaded: ${dishes.length}`);

    // Basic dataset validation
    if (restaurants.length !== 120 || dishes.length !== 3000) {
      throw new Error("Unexpected dataset record count");
    }

    const restaurantIds = new Set(
      restaurants.map((restaurant: any) => restaurant.id),
    );

    const dishIds = new Set(dishes.map((dish: any) => dish.id));

    if (restaurantIds.size !== restaurants.length) {
      throw new Error("Duplicate restaurant IDs found");
    }

    if (dishIds.size !== dishes.length) {
      throw new Error("Duplicate dish IDs found");
    }

    // Verify every dish belongs to an existing restaurant
    const invalidDishes = dishes.filter(
      (dish: any) => !restaurantIds.has(dish.restaurant_id),
    );

    if (invalidDishes.length > 0) {
      throw new Error(
        `${invalidDishes.length} dishes have invalid restaurant IDs`,
      );
    }

    // Prepare restaurant upserts
    const restaurantOperations = restaurants.map((restaurant: any) => ({
      updateOne: {
        filter: { id: restaurant.id },
        update: { $set: restaurant },
        upsert: true,
      },
    }));

    // Prepare dish upserts
    const dishOperations = dishes.map((dish: any) => ({
      updateOne: {
        filter: { id: dish.id },
        update: { $set: dish },
        upsert: true,
      },
    }));

    // Import restaurants
    console.log("Importing restaurants...");

    const restaurantResult = await Restaurant.bulkWrite(
      restaurantOperations as any,
    );

    console.log(`Restaurants inserted: ${restaurantResult.upsertedCount}`);

    // Import dishes
    console.log("Importing dishes...");

    const dishResult = await Dish.bulkWrite(dishOperations as any);

    console.log(`Dishes inserted: ${dishResult.upsertedCount}`);

    // Verify final collection counts
    const restaurantCount = await Restaurant.countDocuments();
    const dishCount = await Dish.countDocuments();

    console.log("\n--- SEEDING SUMMARY ---");
    console.log(`Restaurants in database: ${restaurantCount}`);
    console.log(`Dishes in database: ${dishCount}`);
    console.log("Twiggy dataset seeding completed!");
  } catch (error) {
    console.error("Dataset seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("MongoDB connection closed.");
  }
};

seedDatabase();
