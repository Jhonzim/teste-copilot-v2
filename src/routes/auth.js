const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const router = express.Router();

// Login
router.post('/login', [
  body('username').trim().notEmpty().withMessage('Nome de usuário é obrigatório'),
  body('password').trim().notEmpty().withMessage('Senha é obrigatória')
], async (req, res) => {
  // Validar entrada
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { username, password } = req.body;

    // Buscar usuário no banco de dados
    const [users] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
    
    if (users.length === 0) {
      return res.status(401).json({ error: true, message: 'Credenciais inválidas' });
    }

    const user = users[0];

    // Verificar senha
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: true, message: 'Credenciais inválidas' });
    }

    // Atualizar último login
    await db.query('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);

    // Gerar token JWT
    const token = jwt.sign(
      { 
        id: user.id, 
        username: user.username, 
        name: user.name, 
        role: user.role 
      }, 
      process.env.JWT_SECRET, 
      { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
    );

    // Remover senha do objeto de usuário
    delete user.password;

    // Retornar token e informações do usuário
    res.json({
      user,
      token,
      expiresIn: process.env.JWT_EXPIRES_IN || '24h'
    });
  } catch (error) {
    console.error('Erro no login:', error);
    res.status(500).json({ error: true, message: 'Erro ao fazer login' });
  }
});

// Verificar token
router.get('/verify', async (req, res) => {
  const token = req.headers.authorization?.split(' ')[1] || req.cookies.token;
  
  if (!token) {
    return res.status(401).json({ valid: false, message: 'Token não fornecido' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Verificar se o usuário ainda existe e está ativo
    const [users] = await db.query('SELECT id, username, name, email, role FROM users WHERE id = ?', [decoded.id]);
    
    if (users.length === 0) {
      return res.status(401).json({ valid: false, message: 'Usuário não encontrado' });
    }

    res.json({ valid: true, user: users[0] });
  } catch (error) {
    res.status(401).json({ valid: false, message: 'Token inválido ou expirado' });
  }
});

// Logout (para referência, o logout real deve ser implementado no cliente)
router.post('/logout', (req, res) => {
  res.json({ success: true, message: 'Logout realizado com sucesso' });
});

module.exports = router;