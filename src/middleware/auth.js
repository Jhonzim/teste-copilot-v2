const jwt = require('jsonwebtoken');
require('dotenv').config();

// Middleware para autenticar token JWT
const authenticateJWT = (req, res, next) => {
  // Obter o token do header Authorization ou dos cookies
  const authHeader = req.headers.authorization;
  const token = authHeader ? authHeader.split(' ')[1] : req.cookies.token;

  if (!token) {
    return res.status(401).json({ error: true, message: 'Acesso negado. Token não fornecido.' });
  }

  try {
    // Verificar o token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(403).json({ error: true, message: 'Token inválido ou expirado.' });
  }
};

// Middleware para verificar permissões baseadas em papel
const checkRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: true, message: 'Acesso negado. Usuário não autenticado.' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: true, message: 'Acesso negado. Permissão insuficiente.' });
    }

    next();
  };
};

module.exports = { authenticateJWT, checkRole };