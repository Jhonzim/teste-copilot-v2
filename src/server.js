const express = require('express');
const path = require('path');
const cors = require('cors');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
require('dotenv').config();

// Importar rotas
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const patientRoutes = require('./routes/patients');
const doctorRoutes = require('./routes/doctors');
const appointmentRoutes = require('./routes/appointments');
const procedureRoutes = require('./routes/procedures');
const dashboardRoutes = require('./routes/dashboard');
const settingsRoutes = require('./routes/settings');
const reportRoutes = require('./routes/reports');

// Middleware de autenticação
const { authenticateJWT, checkRole } = require('./middleware/auth');

// Configuração do app Express
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(cookieParser());

// Template engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Arquivos estáticos
app.use(express.static(path.join(__dirname, '../public')));

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/users', authenticateJWT, userRoutes);
app.use('/api/patients', authenticateJWT, patientRoutes);
app.use('/api/doctors', authenticateJWT, doctorRoutes);
app.use('/api/appointments', authenticateJWT, appointmentRoutes);
app.use('/api/procedures', authenticateJWT, procedureRoutes);
app.use('/api/dashboard', authenticateJWT, dashboardRoutes);
app.use('/api/settings', authenticateJWT, checkRole(['admin']), settingsRoutes);
app.use('/api/reports', authenticateJWT, checkRole(['admin', 'receptionist']), reportRoutes);

// Rotas de frontend (SPA)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Middleware de tratamento de erros
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    error: true,
    message: 'Erro interno do servidor',
    details: process.env.NODE_ENV === 'development' ? err.message : null
  });
});

// Iniciar servidor
app.listen(PORT, () => {
  const currentDate = new Date().toISOString().replace('T', ' ').substring(0, 19);
  console.log(`[${currentDate}] Servidor rodando na porta ${PORT}`);
  console.log(`[${currentDate}] Ambiente: ${process.env.NODE_ENV}`);
});

module.exports = app;