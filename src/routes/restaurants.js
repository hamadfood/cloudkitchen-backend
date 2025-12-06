const express = require('express');
const router = express.Router();
const { query, queryOne } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', async (req, res) => {
  try {
    const { status } = req.query;
    
    let queryText = 'SELECT * FROM restaurants WHERE deleted_at IS NULL';
    const params = [];
    
    if (status) {
      params.push(status);
      queryText += ` AND status = $${params.length}`;
    }
    
    queryText += ' ORDER BY created_at DESC';
    
    const result = await query(queryText, params);
    res.json({ restaurants: result.rows });
  } catch (error) {
    console.error('Get restaurants error:', error);
    res.status(500).json({ error: 'Failed to get restaurants' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const restaurant = await queryOne(
      'SELECT * FROM restaurants WHERE id = $1 AND deleted_at IS NULL',
      [id]
    );

    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    res.json({ restaurant });
  } catch (error) {
    console.error('Get restaurant error:', error);
    res.status(500).json({ error: 'Failed to get restaurant' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const {
      name,
      crNumber,
      description,
      cuisineType,
      phone,
      email,
      addressLine1,
      addressLine2,
      city,
      country,
      latitude,
      longitude,
      openingHours,
      averageDailyCovers
    } = req.body;

    if (!name || !crNumber || !addressLine1 || !city) {
      return res.status(400).json({ error: 'Required fields missing' });
    }

    const result = await query(
      `INSERT INTO restaurants (
        owner_user_id, name, cr_number, description, cuisine_type, phone, email,
        address_line1, address_line2, city, country, latitude, longitude,
        opening_hours, average_daily_covers, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *`,
      [
        req.user.id,
        name,
        crNumber,
        description || null,
        cuisineType || null,
        phone || null,
        email || null,
        addressLine1,
        addressLine2 || null,
        city || 'Manama',
        country || 'Bahrain',
        latitude || null,
        longitude || null,
        openingHours ? JSON.stringify(openingHours) : null,
        averageDailyCovers || null,
        'PENDING_APPROVAL'
      ]
    );

    res.status(201).json({ restaurant: result.rows[0] });
  } catch (error) {
    console.error('Create restaurant error:', error);
    res.status(500).json({ error: 'Failed to create restaurant' });
  }
});

router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const restaurant = await queryOne(
      'SELECT owner_user_id FROM restaurants WHERE id = $1 AND deleted_at IS NULL',
      [id]
    );

    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    if (restaurant.owner_user_id !== req.user.id && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updateFields = [];
    const updateValues = [];
    let paramCount = 1;

    const allowedFields = [
      'name', 'description', 'cuisine_type', 'phone', 'email',
      'address_line1', 'address_line2', 'city', 'country',
      'latitude', 'longitude', 'opening_hours', 'average_daily_covers', 'status'
    ];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        const dbField = field === 'cuisineType' ? 'cuisine_type' :
                       field === 'addressLine1' ? 'address_line1' :
                       field === 'addressLine2' ? 'address_line2' :
                       field === 'openingHours' ? 'opening_hours' :
                       field === 'averageDailyCovers' ? 'average_daily_covers' : field;
        
        updateFields.push(`${dbField} = $${paramCount++}`);
        updateValues.push(
          typeof req.body[field] === 'object' ? JSON.stringify(req.body[field]) : req.body[field]
        );
      }
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updateFields.push('updated_at = NOW()');
    updateValues.push(id);

    const result = await query(
      `UPDATE restaurants SET ${updateFields.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      updateValues
    );

    res.json({ restaurant: result.rows[0] });
  } catch (error) {
    console.error('Update restaurant error:', error);
    res.status(500).json({ error: 'Failed to update restaurant' });
  }
});

module.exports = router;
