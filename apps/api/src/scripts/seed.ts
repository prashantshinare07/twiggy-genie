
import fs from "node:fs/promises";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { pool } from "../config/database.js";

type CsvRow = Record<string, string>;

async function seedDatabase() {
  const dataDirectory = path.resolve(process.cwd(), "data");

  const restaurantsCsv = await fs.readFile(
    path.join(dataDirectory, "restaurants.csv"),
    "utf-8"
  );

  const dishesCsv = await fs.readFile(
    path.join(dataDirectory, "dishes.csv"),
    "utf-8"
  );

  const restaurants = parse(restaurantsCsv, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as CsvRow[];

  const dishes = parse(dishesCsv, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as CsvRow[];

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Import restaurants first because dishes reference them.
    for (const restaurant of restaurants) {
      await client.query(
        `INSERT INTO restaurants
          (id, name, city, cuisine, description, lat, lng,
           rating, open_hours, is_open, price_band)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           city = EXCLUDED.city,
           cuisine = EXCLUDED.cuisine,
           description = EXCLUDED.description,
           lat = EXCLUDED.lat,
           lng = EXCLUDED.lng,
           rating = EXCLUDED.rating,
           open_hours = EXCLUDED.open_hours,
           is_open = EXCLUDED.is_open,
           price_band = EXCLUDED.price_band`,
        [
          restaurant.id,
          restaurant.name,
          restaurant.city,
          restaurant.cuisine,
          restaurant.description,
          Number(restaurant.lat),
          Number(restaurant.lng),
          Number(restaurant.rating),
          restaurant.open_hours,
          restaurant.is_open.toLowerCase() === "true",
          Number(restaurant.price_band),
        ]
      );
    }

    // Import dishes after restaurants.
    for (const dish of dishes) {
      const allergens = dish.allergens
        ? dish.allergens.split(";").filter(Boolean)
        : [];

      await client.query(
        `INSERT INTO dishes
          (id, restaurant_id, name, veg_type, jain_friendly,
           spice_level, allergens, price, prep_minutes, rating)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO UPDATE SET
           restaurant_id = EXCLUDED.restaurant_id,
           name = EXCLUDED.name,
           veg_type = EXCLUDED.veg_type,
           jain_friendly = EXCLUDED.jain_friendly,
           spice_level = EXCLUDED.spice_level,
           allergens = EXCLUDED.allergens,
           price = EXCLUDED.price,
           prep_minutes = EXCLUDED.prep_minutes,
           rating = EXCLUDED.rating`,
        [
          dish.id,
          dish.restaurant_id,
          dish.name,
          dish.veg_type,
          dish.jain_friendly.toLowerCase() === "true",
          Number(dish.spice_level),
          allergens,
          Number(dish.price),
          Number(dish.prep_minutes),
          Number(dish.rating),
        ]
      );
    }

    await client.query("COMMIT");

    console.log("Database seeded successfully!");
    console.log(`Restaurants imported: ${restaurants.length}`);
    console.log(`Dishes imported: ${dishes.length}`);
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Database seeding failed:", error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seedDatabase();
