const express = require('express');
const router = express.Router();
const { query, queryOne } = require('../config/db');
const { authenticate } = require('../middleware/auth');

router.get('/', async (req, res) => {
  try {
    const { status, restaurant_id, type, category } = req.query;

    let queryText = `
      SELECT 
        si.*,
        json_build_object(
          'name', r.name,
          'address_line1', r.address_line1,
          'city', r.city
        ) as restaurant
      FROM surplus_items si
      LEFT JOIN restaurants r ON si.restaurant_id = r.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 1;

    if (status) {
      params.push(status);
      queryText += ` AND si.status = $${paramCount++}`;
    } else {
      queryText += ` AND si.status = 'AVAILABLE' AND si.expiry_time > NOW()`;
    }

    if (restaurant_id) {
      params.push(restaurant_id);
      queryText += ` AND si.restaurant_id = $${paramCount++}`;
    }

    if (type) {
      params.push(type);
      queryText += ` AND si.type = $${paramCount++}`;
    }

    if (category) {
      params.push(category);
      queryText += ` AND si.category = $${paramCount++}`;
    }

    queryText += ' ORDER BY si.created_at DESC';

    const result = await query(queryText, params);
    res.json({ surplusItems: result.rows });
  } catch (error) {
    console.error('Get surplus items error:', error);
    res.status(500).json({ error: 'Failed to get surplus items' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(
      `SELECT 
        si.*,
        json_build_object(
          'id', r.id,
          'name', r.name,
          'address_line1', r.address_line1,
          'city', r.city,
          'phone', r.phone,
          'email', r.email
        ) as restaurant
      FROM surplus_items si
      LEFT JOIN restaurants r ON si.restaurant_id = r.id
      WHERE si.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Surplus item not found' });
    }

    res.json({ surplusItem: result.rows[0] });
  } catch (error) {
    console.error('Get surplus item error:', error);
    res.status(500).json({ error: 'Failed to get surplus item' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const {
      restaurant_id,
      menu_item_id,
      title,
      description,
      category,
      quantity_available,
      unit,
      type,
      original_price_per_unit,
      discounted_price_per_unit,
      expiry_time,
      storage_condition,
      image_urls,
      special_notes
    } = req.body;

    if (!restaurant_id || !title || !quantity_available || !expiry_time) {
      return res.status(400).json({ error: 'Required fields missing' });
    }

    // Check restaurant ownership
    const restaurant = await queryOne(
      'SELECT owner_user_id FROM restaurants WHERE id = $1',
      [restaurant_id]
    );

    if (!restaurant || restaurant.owner_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const result = await query(
      `INSERT INTO surplus_items (
        restaurant_id, menu_item_id, title, description, category,
        quantity_available, quantity_reserved, unit, type,
        original_price_per_unit, discounted_price_per_unit, expiry_time,
        storage_condition, image_urls, special_notes, status, created_by_user_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      RETURNING *`,
      [
        restaurant_id,
        menu_item_id || null,
        title,
        description || null,
        category || 'Other',
        quantity_available,
        0,
        unit || 'portion',
        type || 'DISCOUNTED',
        original_price_per_unit || null,
        discounted_price_per_unit || null,
        expiry_time,
        storage_condition || null,
        image_urls ? JSON.stringify(image_urls) : '[]',
        special_notes || null,
        'AVAILABLE',
        req.user.id
      ]
    );

    res.status(201).json({ surplusItem: result.rows[0] });
  } catch (error) {
    console.error('Create surplus item error:', error);
    res.status(500).json({ error: 'Failed to create surplus item' });
  }
});

router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    // Check ownership through restaurant
    const item = await queryOne(
      `SELECT si.restaurant_id, r.owner_user_id
       FROM surplus_items si
       LEFT JOIN restaurants r ON si.restaurant_id = r.id
       WHERE si.id = $1`,
      [id]
    );

    if (!item || item.owner_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updateFields = [];
    const updateValues = [];
    let paramCount = 1;

    const allowedFields = [
      'title', 'description', 'category', 'quantity_available',
      'unit', 'type', 'original_price_per_unit', 'discounted_price_per_unit',
      'expiry_time', 'storage_condition', 'image_urls', 'special_notes', 'status'
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updateFields.push(`${field} = $${paramCount++}`);
        updateValues.push(
          Array.isArray(req.body[field]) ? JSON.stringify(req.body[field]) : req.body[field]
        );
      }
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updateValues.push(id);

    const result = await query(
      `UPDATE surplus_items SET ${updateFields.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      updateValues
    );

    res.json({ surplusItem: result.rows[0] });
  } catch (error) {
    console.error('Update surplus item error:', error);
    res.status(500).json({ error: 'Failed to update surplus item' });
  }
});

module.exports = router;
