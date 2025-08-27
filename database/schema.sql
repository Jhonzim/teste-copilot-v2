CREATE DATABASE IF NOT EXISTS clinica_oftalmologica;
USE clinica_oftalmologica;

-- Tabela de usuários (administradores, recepcionistas, etc.)
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  role ENUM('admin', 'receptionist', 'doctor') NOT NULL,
  last_login DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Tabela de médicos
CREATE TABLE doctors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  name VARCHAR(100) NOT NULL,
  crm VARCHAR(20) NOT NULL UNIQUE,
  specialization VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  photo VARCHAR(255),
  bio TEXT,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Tabela de pacientes
CREATE TABLE patients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  cpf VARCHAR(14) UNIQUE,
  date_of_birth DATE NOT NULL,
  gender ENUM('M', 'F', 'O') NOT NULL,
  email VARCHAR(100),
  phone VARCHAR(20) NOT NULL,
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(50),
  zip_code VARCHAR(10),
  health_insurance VARCHAR(100),
  health_insurance_number VARCHAR(50),
  emergency_contact VARCHAR(100),
  emergency_phone VARCHAR(20),
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Tabela de procedimentos
CREATE TABLE procedures (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  duration INT NOT NULL, -- duração em minutos
  price DECIMAL(10,2) NOT NULL,
  color VARCHAR(7) DEFAULT '#3498db',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Tabela de agendamentos
CREATE TABLE appointments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  doctor_id INT NOT NULL,
  procedure_id INT NOT NULL,
  date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  status ENUM('scheduled', 'confirmed', 'completed', 'canceled', 'no_show') DEFAULT 'scheduled',
  payment_status ENUM('pending', 'paid', 'refunded', 'insurance') DEFAULT 'pending',
  notes TEXT,
  confirmation_sent BOOLEAN DEFAULT FALSE,
  reminder_sent BOOLEAN DEFAULT FALSE,
  created_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id),
  FOREIGN KEY (procedure_id) REFERENCES procedures(id),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Tabela de horários disponíveis dos médicos
CREATE TABLE doctor_availability (
  id INT AUTO_INCREMENT PRIMARY KEY,
  doctor_id INT NOT NULL,
  day_of_week ENUM('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday') NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_available BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
);

-- Tabela de dias indisponíveis (férias, feriados, etc.)
CREATE TABLE unavailable_dates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  doctor_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
);

-- Tabela de histórico médico
CREATE TABLE medical_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patient_id INT NOT NULL,
  appointment_id INT NOT NULL,
  doctor_id INT NOT NULL,
  diagnosis TEXT,
  prescription TEXT,
  exam_results TEXT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (patient_id) REFERENCES patients(id),
  FOREIGN KEY (appointment_id) REFERENCES appointments(id),
  FOREIGN KEY (doctor_id) REFERENCES doctors(id)
);

-- Tabela de notificações
CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type ENUM('info', 'success', 'warning', 'error') DEFAULT 'info',
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Tabela de configurações da clínica
CREATE TABLE clinic_settings (
  id INT PRIMARY KEY DEFAULT 1,
  clinic_name VARCHAR(100) NOT NULL,
  address TEXT,
  phone VARCHAR(20),
  email VARCHAR(100),
  logo VARCHAR(255),
  working_hours TEXT,
  appointment_interval INT DEFAULT 30, -- intervalo padrão entre consultas em minutos
  reminder_hours INT DEFAULT 24, -- horas antes para enviar lembrete
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Inserir usuário administrador padrão (senha: admin123)
INSERT INTO users (username, password, name, email, role) 
VALUES ('admin', '$2b$10$EpRnTzVlqHNP0.fUbXUwSOyuiXe/QLSUG6xNekdHgTGmrpHEfIoxm', 'Administrador', 'admin@clinica.com', 'admin');

-- Inserir configurações iniciais da clínica
INSERT INTO clinic_settings (clinic_name, address, phone, email, working_hours, appointment_interval, reminder_hours)
VALUES ('Clínica Oftalmológica', 'Av. Principal, 123 - Centro', '(11) 3456-7890', 'contato@clinicaoftalmologica.com.br', 'Segunda a Sexta: 08:00 - 18:00, Sábado: 08:00 - 12:00', 30, 24);

-- Inserir alguns médicos de exemplo
INSERT INTO doctors (name, crm, specialization, email, phone, bio, active) 
VALUES 
('Dr. João Silva', 'CRM/SP 12345', 'Oftalmologia Geral', 'joao.silva@clinica.com', '(11) 98765-4321', 'Especialista em oftalmologia geral com mais de 15 anos de experiência.', true),
('Dra. Maria Santos', 'CRM/SP 54321', 'Retina', 'maria.santos@clinica.com', '(11) 91234-5678', 'Especialista em doenças da retina e cirurgias vítreo-retinianas.', true),
('Dr. Carlos Oliveira', 'CRM/SP 67890', 'Catarata', 'carlos.oliveira@clinica.com', '(11) 99876-5432', 'Especialista em cirurgia de catarata e lentes intraoculares.', true);

-- Inserir disponibilidade dos médicos
INSERT INTO doctor_availability (doctor_id, day_of_week, start_time, end_time)
VALUES
(1, 'monday', '08:00:00', '12:00:00'),
(1, 'monday', '14:00:00', '18:00:00'),
(1, 'wednesday', '08:00:00', '12:00:00'),
(1, 'wednesday', '14:00:00', '18:00:00'),
(1, 'friday', '08:00:00', '12:00:00'),
(2, 'tuesday', '08:00:00', '12:00:00'),
(2, 'tuesday', '14:00:00', '18:00:00'),
(2, 'thursday', '08:00:00', '12:00:00'),
(2, 'thursday', '14:00:00', '18:00:00'),
(3, 'monday', '14:00:00', '18:00:00'),
(3, 'wednesday', '14:00:00', '18:00:00'),
(3, 'friday', '08:00:00', '12:00:00'),
(3, 'friday', '14:00:00', '18:00:00');

-- Inserir procedimentos
INSERT INTO procedures (name, description, duration, price, color)
VALUES
('Consulta Oftalmológica', 'Consulta completa com oftalmologista', 30, 250.00, '#3498db'),
('Exame de Fundo de Olho', 'Avaliação da retina e estruturas internas', 20, 150.00, '#2ecc71'),
('Tonometria', 'Medição da pressão intraocular', 15, 100.00, '#9b59b6'),
('Cirurgia de Catarata', 'Remoção de catarata com implante de lente intraocular', 120, 4500.00, '#e74c3c'),
('Mapeamento de Retina', 'Exame detalhado da retina', 45, 300.00, '#f39c12'),
('Refração', 'Exame para prescrição de óculos', 20, 120.00, '#1abc9c'),
('Topografia Corneana', 'Mapeamento da córnea', 30, 280.00, '#d35400');

-- Inserir alguns pacientes de exemplo
INSERT INTO patients (name, cpf, date_of_birth, gender, email, phone, address, city, state, zip_code, health_insurance)
VALUES
('Ana Paula Silva', '123.456.789-10', '1980-05-15', 'F', 'ana.silva@email.com', '(11) 98765-4321', 'Rua das Flores, 123', 'São Paulo', 'SP', '01234-567', 'Unimed'),
('Carlos Eduardo Santos', '987.654.321-00', '1975-10-20', 'M', 'carlos.santos@email.com', '(11) 91234-5678', 'Av. Paulista, 1000', 'São Paulo', 'SP', '01310-100', 'Amil'),
('Mariana Costa', '111.222.333-44', '1990-03-25', 'F', 'mariana.costa@email.com', '(11) 99988-7766', 'Rua Augusta, 500', 'São Paulo', 'SP', '01305-000', 'SulAmérica'),
('Pedro Henrique Oliveira', '555.666.777-88', '1985-12-10', 'M', 'pedro.oliveira@email.com', '(11) 92233-4455', 'Rua Oscar Freire, 200', 'São Paulo', 'SP', '01426-000', 'Bradesco Saúde');