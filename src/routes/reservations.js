const express = require('express');
const router = express.Router();
const { query, queryOne } = require('../config/db');
const { authenticate } = require('../middleware/auth');

router.get('/', authenticate, async (req, res) => {
  try {
    let queryText = `
      SELECT 
        r.*,
        json_build_object(
          'id', si.id,
          'title', si.title,
          'description', si.description,
          'restaurant', json_build_object(
            'id', rest.id,
            'name', rest.name,
            'address_line1', rest.address_line1,
            'city', rest.city
          )
        ) as surplus_item,
        json_build_object(
          'name', u.name,
          'email', u.email
        ) as user
      FROM reservations r
      LEFT JOIN surplus_items si ON r.surplus_item_id = si.id
      LEFT JOIN restaurants rest ON si.restaurant_id = rest.id
      LEFT JOIN users u ON r.requester_id = u.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 1;

    if (req.user.role === 'NGO' || req.user.role === 'CUSTOMER') {
      params.push(req.user.id);
      queryText += ` AND r.requester_id = $${paramCount++}`;
    } else if (req.user.role === 'RESTAURANT_MANAGER' || req.user.role === 'KITCHEN_STAFF') {
      // Get restaurants owned by user
      const restaurants = await query(
        'SELECT id FROM restaurants WHERE owner_user_id = $1',
        [req.user.id]
      );

      if (restaurants.rows.length === 0) {
        return res.json({ reservations: [] });
      }

      const restaurantIds = restaurants.rows.map(r => r.id);
      
      // Get surplus items for these restaurants
      const surplusItems = await query(
        `SELECT id FROM surplus_items WHERE restaurant_id = ANY($1::uuid[])`,
        [restaurantIds]
      );

      if (surplusItems.rows.length === 0) {
        return res.json({ reservations: [] });
      }

      const surplusItemIds = surplusItems.rows.map(s => s.id);
      params.push(surplusItemIds);
      queryText += ` AND r.surplus_item_id = ANY($${paramCount++}::uuid[])`;
    }

    queryText += ' ORDER BY r.created_at DESC';

    const result = await query(queryText, params);
    res.json({ reservations: result.rows });
  } catch (error) {
    console.error('Get reservations error:', error);
    res.status(500).json({ error: 'Failed to get reservations' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const {
      surplus_item_id,
      quantity_requested,
      pickup_window_start,
      pickup_window_end,
      special_notes
    } = req.body;

    if (!surplus_item_id || !quantity_requested || !pickup_window_start || !pickup_window_end) {
      return res.status(400).json({ error: 'Required fields missing' });
    }

    // Check surplus item availability
    const surplusItem = await queryOne(
      'SELECT quantity_available, quantity_reserved, expiry_time, status FROM surplus_items WHERE id = $1',
      [surplus_item_id]
    );

    if (!surplusItem) {
      return res.status(404).json({ error: 'Surplus item not found' });
    }

    if (surplusItem.status !== 'AVAILABLE') {
      return res.status(400).json({ error: 'Item is not available' });
    }

    const available = surplusItem.quantity_available - surplusItem.quantity_reserved;
    if (quantity_requested > available) {
      return res.status(400).json({ error: 'Requested quantity exceeds available' });
    }

    // Get user role
    const user = await queryOne('SELECT role FROM users WHERE id = $1', [req.user.id]);
    const requesterType = user.role === 'NGO' ? 'NGO' : 'CUSTOMER';

    // Create reservation
    const result = await query(
      `INSERT INTO reservations (
        surplus_item_id, requester_id, requester_type, quantity_requested,
        status, pickup_window_start, pickup_window_end, special_notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        surplus_item_id,
        req.user.id,
        requesterType,
        quantity_requested,
        'PENDING',
        pickup_window_start,
        pickup_window_end,
        special_notes || null
      ]
    );

    // Update surplus item
    await query(
      `UPDATE surplus_items 
       SET quantity_reserved = quantity_reserved + $1,
           status = CASE 
             WHEN (quantity_reserved + $1) >= quantity_available THEN 'RESERVED'
             ELSE 'AVAILABLE'
           END
       WHERE id = $2`,
      [quantity_requested, surplus_item_id]
    );

    res.status(201).json({ reservation: result.rows[0] });
  } catch (error) {
    console.error('Create reservation error:', error);
    res.status(500).json({ error: 'Failed to create reservation' });
  }
});

router.put('/:id/status', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    const result = await query(
      'UPDATE reservations SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Reservation not found' });
    }

    res.json({ reservation: result.rows[0] });
  } catch (error) {
    console.error('Update reservation error:', error);
    res.status(500).json({ error: 'Failed to update reservation' });
  }
});

module.exports = router;
