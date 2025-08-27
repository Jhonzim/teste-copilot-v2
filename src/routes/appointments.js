const express = require('express');
const { body, validationResult } = require('express-validator');
const moment = require('moment');
const db = require('../config/database');
const router = express.Router();

// Obter todos os agendamentos (com paginação e filtros)
router.get('/', async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 20, 
      startDate, 
      endDate, 
      doctorId, 
      patientId,
      status,
      search
    } = req.query;
    
    const offset = (page - 1) * limit;
    let queryParams = [];
    
    // Construir a query base
    let query = `
      SELECT a.*, 
        p.name as patient_name, 
        d.name as doctor_name, 
        pr.name as procedure_name,
        pr.color as procedure_color
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN doctors d ON a.doctor_id = d.id
      JOIN procedures pr ON a.procedure_id = pr.id
      WHERE 1=1
    `;
    
    // Adicionar filtros à query
    if (startDate) {
      query += ' AND a.date >= ?';
      queryParams.push(startDate);
    }
    
    if (endDate) {
      query += ' AND a.date <= ?';
      queryParams.push(endDate);
    }
    
    if (doctorId) {
      query += ' AND a.doctor_id = ?';
      queryParams.push(doctorId);
    }
    
    if (patientId) {
      query += ' AND a.patient_id = ?';
      queryParams.push(patientId);
    }
    
    if (status) {
      query += ' AND a.status = ?';
      queryParams.push(status);
    }
    
    if (search) {
      query += ' AND (p.name LIKE ? OR p.cpf LIKE ? OR d.name LIKE ?)';
      const searchTerm = `%${search}%`;
      queryParams.push(searchTerm, searchTerm, searchTerm);
    }
    
    // Adicionar ordem e paginação
    query += ' ORDER BY a.date ASC, a.start_time ASC LIMIT ? OFFSET ?';
    queryParams.push(parseInt(limit), parseInt(offset));
    
    // Contar o total de registros (sem paginação)
    let countQuery = `
      SELECT COUNT(*) as total
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN doctors d ON a.doctor_id = d.id
      WHERE 1=1
    `;
    
    // Adicionar os mesmos filtros à query de contagem
    if (startDate) {
      countQuery += ' AND a.date >= ?';
    }
    
    if (endDate) {
      countQuery += ' AND a.date <= ?';
    }
    
    if (doctorId) {
      countQuery += ' AND a.doctor_id = ?';
    }
    
    if (patientId) {
      countQuery += ' AND a.patient_id = ?';
    }
    
    if (status) {
      countQuery += ' AND a.status = ?';
    }
    
    if (search) {
      countQuery += ' AND (p.name LIKE ? OR p.cpf LIKE ? OR d.name LIKE ?)';
    }
    
    // Remover os parâmetros de paginação da contagem
    const countParams = queryParams.slice(0, -2);
    
    // Executar as queries
    const [appointments] = await db.query(query, queryParams);
    const [countResult] = await db.query(countQuery, countParams);
    
    const total = countResult[0].total;
    const totalPages = Math.ceil(total / limit);
    
    res.json({
      data: appointments,
      meta: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages
      }
    });
  } catch (error) {
    console.error('Erro ao obter agendamentos:', error);
    res.status(500).json({ error: true, message: 'Erro ao obter agendamentos' });
  }
});

// Obter agendamento por ID
router.get('/:id', async (req, res) => {
  try {
    const [appointments] = await db.query(`
      SELECT a.*, 
        p.name as patient_name, p.phone as patient_phone, p.email as patient_email,
        d.name as doctor_name, 
        pr.name as procedure_name, pr.duration as procedure_duration
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id
      JOIN doctors d ON a.doctor_id = d.id
      JOIN procedures pr ON a.procedure_id = pr.id
      WHERE a.id = ?
    `, [req.params.id]);
    
    if (appointments.length === 0) {
      return res.status(404).json({ error: true, message: 'Agendamento não encontrado' });
    }
    
    res.json(appointments[0]);
  } catch (error) {
    console.error('Erro ao obter agendamento:', error);
    res.status(500).json({ error: true, message: 'Erro ao obter agendamento' });
  }
});

// Criar novo agendamento
router.post('/', [
  body('patient_id').isInt().withMessage('ID do paciente inválido'),
  body('doctor_id').isInt().withMessage('ID do médico inválido'),
  body('procedure_id').isInt().withMessage('ID do procedimento inválido'),
  body('date').isDate().withMessage('Data inválida'),
  body('start_time').matches(/^([01]\d|2[0-3]):([0-5]\d)$/).withMessage('Hora de início inválida'),
  body('end_time').matches(/^([01]\d|2[0-3]):([0-5]\d)$/).withMessage('Hora de término inválida')
], async (req, res) => {
  // Validar entrada
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  
  try {
    const { 
      patient_id, 
      doctor_id, 
      procedure_id, 
      date, 
      start_time, 
      end_time, 
      notes,
      status = 'scheduled',
      payment_status = 'pending'
    } = req.body;
    
    // Verificar se o horário está disponível para o médico
    const [conflicts] = await db.query(`
      SELECT * FROM appointments 
      WHERE doctor_id = ? 
      AND date = ? 
      AND ((start_time <= ? AND end_time > ?) OR (start_time < ? AND end_time >= ?))
      AND status NOT IN ('canceled', 'no_show')
    `, [doctor_id, date, start_time, start_time, end_time, end_time]);
    
    if (conflicts.length > 0) {
      return res.status(409).json({ 
        error: true, 
        message: 'Conflito de horário para o médico selecionado',
        conflict: conflicts[0]
      });
    }
    
    // Verificar disponibilidade do médico no dia da semana
    const dateObj = new Date(date);
    const dayOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][dateObj.getDay()];
    
    const [availability] = await db.query(`
      SELECT * FROM doctor_availability
      WHERE doctor_id = ? 
      AND day_of_week = ?
      AND start_time <= ? 
      AND end_time >= ?
      AND is_available = true
    `, [doctor_id, dayOfWeek, start_time, end_time]);
    
    if (availability.length === 0) {
      return res.status(400).json({ 
        error: true, 
        message: 'O médico não está disponível neste horário' 
      });
    }
    
    // Verificar dias indisponíveis (férias, feriados, etc.)
    const [unavailableDates] = await db.query(`
      SELECT * FROM unavailable_dates
      WHERE doctor_id = ?
      AND ? BETWEEN start_date AND end_date
    `, [doctor_id, date]);
    
    if (unavailableDates.length > 0) {
      return res.status(400).json({
        error: true,
        message: `O médico não está disponível nesta data: ${unavailableDates[0].reason || 'Dia indisponível'}`
      });
    }
    
    // Criar agendamento
    const [result] = await db.query(`
      INSERT INTO appointments 
      (patient_id, doctor_id, procedure_id, date, start_time, end_time, notes, status, payment_status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      patient_id, 
      doctor_id, 
      procedure_id, 
      date, 
      start_time, 
      end_time, 
      notes, 
      status,
      payment_status,
      req.user.id
    ]);
    
    res.status(201).json({
      id: result.insertId,
      message: 'Agendamento criado com sucesso'
    });
  } catch (error) {
    console.error('Erro ao criar agendamento:', error);
    res.status(500).json({ error: true, message: 'Erro ao criar agendamento' });
  }
});

// Atualizar agendamento
router.put('/:id', [
  body('patient_id').optional().isInt().withMessage('ID do paciente inválido'),
  body('doctor_id').optional().isInt().withMessage('ID do médico inválido'),
  body('procedure_id').optional().isInt().withMessage('ID do procedimento inválido'),
  body('date').optional().isDate().withMessage('Data inválida'),
  body('start_time').optional().matches(/^([01]\d|2[0-3]):([0-5]\d)$/).withMessage('Hora de início inválida'),
  body('end_time').optional().matches(/^([01]\d|2[0-3]):([0-5]\d)$/).withMessage('Hora de término inválida'),
  body('status').optional().isIn(['scheduled', 'confirmed', 'completed', 'canceled', 'no_show']).withMessage('Status inválido'),
  body('payment_status').optional().isIn(['pending', 'paid', 'refunded', 'insurance']).withMessage('Status de pagamento inválido')
], async (req, res) => {
  // Validar entrada
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  
  try {
    const { 
      patient_id, 
      doctor_id, 
      procedure_id, 
      date, 
      start_time, 
      end_time, 
      notes,
      status,
      payment_status
    } = req.body;
    
    // Verificar se o agendamento existe
    const [existingAppointment] = await db.query('SELECT * FROM appointments WHERE id = ?', [req.params.id]);
    
    if (existingAppointment.length === 0) {
      return res.status(404).json({ error: true, message: 'Agendamento não encontrado' });
    }
    
    // Se estiver alterando médico, data ou horário, verificar disponibilidade
    if ((doctor_id && doctor_id !== existingAppointment[0].doctor_id) || 
        (date && date !== existingAppointment[0].date) || 
        (start_time && start_time !== existingAppointment[0].start_time) || 
        (end_time && end_time !== existingAppointment[0].end_time)) {
      
      const checkDoctorId = doctor_id || existingAppointment[0].doctor_id;
      const checkDate = date || existingAppointment[0].date;
      const checkStartTime = start_time || existingAppointment[0].start_time;
      const checkEndTime = end_time || existingAppointment[0].end_time;
      
      // Verificar conflitos com outros agendamentos
      const [conflicts] = await db.query(`
        SELECT * FROM appointments 
        WHERE doctor_id = ? 
        AND date = ? 
        AND ((start_time <= ? AND end_time > ?) OR (start_time < ? AND end_time >= ?))
        AND status NOT IN ('canceled', 'no_show')
        AND id != ?
      `, [checkDoctorId, checkDate, checkStartTime, checkStartTime, checkEndTime, checkEndTime, req.params.id]);
      
      if (conflicts.length > 0) {
        return res.status(409).json({ 
          error: true, 
          message: 'Conflito de horário para o médico selecionado',
          conflict: conflicts[0]
        });
      }
      
      // Verificar disponibilidade do médico
      const dateObj = new Date(checkDate);
      const dayOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][dateObj.getDay()];
      
      const [availability] = await db.query(`
        SELECT * FROM doctor_availability
        WHERE doctor_id = ? 
        AND day_of_week = ?
        AND start_time <= ? 
        AND end_time >= ?
        AND is_available = true
      `, [checkDoctorId, dayOfWeek, checkStartTime, checkEndTime]);
      
      if (availability.length === 0) {
        return res.status(400).json({ 
          error: true, 
          message: 'O médico não está disponível neste horário' 
        });
      }
      
      // Verificar dias indisponíveis
      const [unavailableDates] = await db.query(`
        SELECT * FROM unavailable_dates
        WHERE doctor_id = ?
        AND ? BETWEEN start_date AND end_date
      `, [checkDoctorId, checkDate]);
      
      if (unavailableDates.length > 0) {
        return res.status(400).json({
          error: true,
          message: `O médico não está disponível nesta data: ${unavailableDates[0].reason || 'Dia indisponível'}`
        });
      }
    }
    
    // Construir query de atualização dinamicamente
    let updateQuery = 'UPDATE appointments SET ';
    const updateParams = [];
    
    if (patient_id !== undefined) {
      updateQuery += 'patient_id = ?, ';
      updateParams.push(patient_id);
    }
    
    if (doctor_id !== undefined) {
      updateQuery += 'doctor_id = ?, ';
      updateParams.push(doctor_id);
    }
    
    if (procedure_id !== undefined) {
      updateQuery += 'procedure_id = ?, ';
      updateParams.push(procedure_id);
    }
    
    if (date !== undefined) {
      updateQuery += 'date = ?, ';
      updateParams.push(date);
    }
    
    if (start_time !== undefined) {
      updateQuery += 'start_time = ?, ';
      updateParams.push(start_time);
    }
    
    if (end_time !== undefined) {
      updateQuery += 'end_time = ?, ';
      updateParams.push(end_time);
    }
    
    if (notes !== undefined) {
      updateQuery += 'notes = ?, ';
      updateParams.push(notes);
    }
    
    if (status !== undefined) {
      updateQuery += 'status = ?, ';
      updateParams.push(status);
    }
    
    if (payment_status !== undefined) {
      updateQuery += 'payment_status = ?, ';
      updateParams.push(payment_status);
    }
    
    // Remover a vírgula final e adicionar WHERE
    updateQuery = updateQuery.slice(0, -2) + ' WHERE id = ?';
    updateParams.push(req.params.id);
    
    // Executar atualização
    const [result] = await db.query(updateQuery, updateParams);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: true, message: 'Agendamento não encontrado' });
    }
    
    res.json({ message: 'Agendamento atualizado com sucesso' });
  } catch (error) {
    console.error('Erro ao atualizar agendamento:', error);
    res.status(500).json({ error: true, message: 'Erro ao atualizar agendamento' });
  }
});

// Cancelar agendamento
router.patch('/:id/cancel', async (req, res) => {
  try {
    const { reason } = req.body;
    
    const [result] = await db.query(
      'UPDATE appointments SET status = "canceled", notes = CONCAT(IFNULL(notes, ""), ?\n) WHERE id = ?',
      [reason ? `\n[Cancelamento: ${reason}]` : '\n[Cancelado]', req.params.id]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: true, message: 'Agendamento não encontrado' });
    }
    
    res.json({ message: 'Agendamento cancelado com sucesso' });
  } catch (error) {
    console.error('Erro ao cancelar agendamento:', error);
    res.status(500).json({ error: true, message: 'Erro ao cancelar agendamento' });
  }
});

// Marcar como "não compareceu"
router.patch('/:id/no-show', async (req, res) => {
  try {
    const [result] = await db.query(
      'UPDATE appointments SET status = "no_show" WHERE id = ?',
      [req.params.id]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: true, message: 'Agendamento não encontrado' });
    }
    
    res.json({ message: 'Agendamento marcado como não compareceu' });
  } catch (error) {
    console.error('Erro ao marcar não comparecimento:', error);
    res.status(500).json({ error: true, message: 'Erro ao marcar não comparecimento' });
  }
});

// Obter horários disponíveis para um médico em uma data específica
router.get('/available-slots', async (req, res) => {
  try {
    const { doctor_id, date, procedure_id } = req.query;
    
    if (!doctor_id || !date) {
      return res.status(400).json({ error: true, message: 'ID do médico e data são obrigatórios' });
    }
    
    // Obter duração do procedimento
    let procedureDuration = 30; // duração padrão em minutos
    
    if (procedure_id) {
      const [procedures] = await db.query('SELECT duration FROM procedures WHERE id = ?', [procedure_id]);
      if (procedures.length > 0) {
        procedureDuration = procedures[0].duration;
      }
    }
    
    // Obter configuração de intervalo entre consultas
    const [settings] = await db.query('SELECT appointment_interval FROM clinic_settings LIMIT 1');
    const appointmentInterval = settings.length > 0 ? settings[0].appointment_interval : 30;
    
    // Obter dia da semana
    const dateObj = new Date(date);
    const dayOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][dateObj.getDay()];
    
    // Verificar se o médico está disponível neste dia da semana
    const [availability] = await db.query(`
      SELECT * FROM doctor_availability
      WHERE doctor_id = ? 
      AND day_of_week = ?
      AND is_available = true
      ORDER BY start_time
    `, [doctor_id, dayOfWeek]);
    
    if (availability.length === 0) {
      return res.json({ available: false, message: 'Médico não atende neste dia da semana', slots: [] });
    }
    
    // Verificar se o médico não está de férias ou afastado
    const [unavailableDates] = await db.query(`
      SELECT * FROM unavailable_dates
      WHERE doctor_id = ?
      AND ? BETWEEN start_date AND end_date
    `, [doctor_id, date]);
    
    if (unavailableDates.length > 0) {
      return res.json({ 
        available: false, 
        message: `Médico indisponível: ${unavailableDates[0].reason || 'Dia bloqueado'}`, 
        slots: [] 
      });
    }
    
    // Obter agendamentos existentes para este médico e data
    const [existingAppointments] = await db.query(`
      SELECT start_time, end_time FROM appointments
      WHERE doctor_id = ? 
      AND date = ?
      AND status NOT IN ('canceled', 'no_show')
      ORDER BY start_time
    `, [doctor_id, date]);
    
    // Calcular slots disponíveis
    const availableSlots = [];
    
    availability.forEach(slot => {
      let currentTime = moment(slot.start_time, 'HH:mm:ss');
      const endTime = moment(slot.end_time, 'HH:mm:ss');
      
      while (currentTime.add(procedureDuration, 'minutes').isSameOrBefore(endTime)) {
        const slotStart = currentTime.clone().subtract(procedureDuration, 'minutes');
        const slotEnd = currentTime.clone();
        
        // Verificar se o slot não conflita com agendamentos existentes
        const hasConflict = existingAppointments.some(appointment => {
          const appointmentStart = moment(appointment.start_time, 'HH:mm:ss');
          const appointmentEnd = moment(appointment.end_time, 'HH:mm:ss');
          
          return (
            (slotStart.isSameOrAfter(appointmentStart) && slotStart.isBefore(appointmentEnd)) ||
            (slotEnd.isAfter(appointmentStart) && slotEnd.isSameOrBefore(appointmentEnd)) ||
            (slotStart.isBefore(appointmentStart) && slotEnd.isAfter(appointmentEnd))
          );
        });
        
        if (!hasConflict) {
          availableSlots.push({
            start: slotStart.format('HH:mm'),
            end: slotEnd.format('HH:mm')
          });
        }
        
        // Avançar para o próximo intervalo
        currentTime.add(appointmentInterval - procedureDuration, 'minutes');
      }
    });
    
    res.json({
      available: true,
      date,
      doctor_id,
      slots: availableSlots
    });
  } catch (error) {
    console.error('Erro ao obter horários disponíveis:', error);
    res.status(500).json({ error: true, message: 'Erro ao obter horários disponíveis' });
  }
});

module.exports = router;