import { query } from './_lib/db.js';
import { authenticateRequest } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const auth = await authenticateRequest(req);
    const { action, ...payload } = req.body || {};

    if (!action) {
      const [mealsRes, ingredientsRes, logisticsRes] = await Promise.all([
        query('SELECT meal_id AS "MealID", name AS "Name", date AS "Date", meal_type AS "MealType", description AS "Description", instructions AS "Instructions" FROM meals ORDER BY date, meal_type'),
        query('SELECT ingredient_id AS "IngredientID", meal_id AS "MealID", name AS "Name", quantity AS "Quantity", unit AS "Unit" FROM meal_ingredients ORDER BY meal_id'),
        query('SELECT member_name AS "MemberName", arrival_date AS "ArrivalDate", arrival_time AS "ArrivalTime", transport AS "Transport", needs_pickup AS "NeedsPickup", departure_date AS "DepartureDate", camping_type AS "CampingType", tent_size AS "TentSize", notes AS "Notes", no_org_dates AS "NoOrgDates" FROM member_logistics ORDER BY member_name'),
      ]);
      return res.status(200).json({ meals: mealsRes.rows, ingredients: ingredientsRes.rows, logistics: logisticsRes.rows });
    }

    if (!auth.admin) return res.status(401).json({ error: 'Admin required' });

    switch (action) {
      case 'upsert-meal': {
        const { mealId, name, date, mealType, description, instructions } = payload;
        if (!mealId || !name || !date) return res.status(400).json({ error: 'mealId, name, date required' });
        await query(
          `INSERT INTO meals (meal_id, name, date, meal_type, description, instructions)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (meal_id) DO UPDATE SET name=$2, date=$3, meal_type=$4, description=$5, instructions=$6`,
          [mealId, name, date, mealType||'', description||'', instructions||'']
        );
        break;
      }
      case 'delete-meal': {
        const { mealId } = payload;
        if (!mealId) return res.status(400).json({ error: 'mealId required' });
        // CASCADE on meal_ingredients handles ingredient cleanup
        await query('DELETE FROM meals WHERE meal_id = $1', [mealId]);
        break;
      }
      case 'upsert-ingredient': {
        const { ingredientId, mealId, name, quantity, unit } = payload;
        if (!ingredientId || !mealId || !name) return res.status(400).json({ error: 'ingredientId, mealId, name required' });
        await query(
          `INSERT INTO meal_ingredients (ingredient_id, meal_id, name, quantity, unit)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (ingredient_id) DO UPDATE SET meal_id=$2, name=$3, quantity=$4, unit=$5`,
          [ingredientId, mealId, name, quantity!=null ? String(quantity) : '', unit||'']
        );
        break;
      }
      case 'delete-ingredient': {
        const { ingredientId } = payload;
        if (!ingredientId) return res.status(400).json({ error: 'ingredientId required' });
        const r = await query('DELETE FROM meal_ingredients WHERE ingredient_id = $1', [ingredientId]);
        if (r.rowCount === 0) return res.status(404).json({ error: 'Ingredient not found' });
        break;
      }
      default:
        return res.status(400).json({ error: 'Unknown action' });
    }
    return res.status(200).json({ success: true });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error('Meals API error:', e);
    return res.status(500).json({ error: 'Failed' });
  }
}
