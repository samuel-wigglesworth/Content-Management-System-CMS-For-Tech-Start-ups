/**
 * Tech Innovations CMS - Local ALB Emulation Gateway
 * Emulates the AWS Application Load Balancer & Nginx reverse proxy.
 * Listens on port 80 (HTTP default) and port 3000.
 * Proxies /api and /health to the backend API on port 4000.
 * Serves the React frontend on all other routes.
 */

const express = require('express');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const cmsRoot = __dirname;
const frontendDist = path.join(cmsRoot, 'frontend', 'dist');
const backendDir = path.join(cmsRoot, 'backend');
const backendEntry = path.join(backendDir, 'src', 'server.js');

// 1. Start the Backend API (port 4000)
console.log('==> Starting CMS Backend API on port 4000...');
const backendProcess = spawn(process.execPath, [backendEntry], {
  cwd: backendDir,
  stdio: 'inherit',
  env: { ...process.env, PORT: '4000' }
});

backendProcess.on('error', (err) => {
  console.error('Backend process error:', err);
});

// Clean up child process when gateway terminates
process.on('SIGINT', () => {
  backendProcess.kill();
  process.exit(0);
});
process.on('SIGTERM', () => {
  backendProcess.kill();
  process.exit(0);
});

// 2. Gateway Express App
const app = express();

// Security / ALB & CORS Headers
app.use((req, res, next) => {
  res.setHeader('X-Forwarded-By', 'app-cms-alb-296550420.us-east-1.elb.amazonaws.com');
  res.setHeader('Server', 'awselb/2.0');
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Collect body buffer for proxying so retries work seamlessly
function forwardRequest(req, res, targetPath) {
  const chunks = [];
  req.on('data', chunk => chunks.push(chunk));
  req.on('end', () => {
    const bodyBuffer = Buffer.concat(chunks);
    attemptProxy(req, res, targetPath, bodyBuffer, 10);
  });
}

function attemptProxy(req, res, targetPath, bodyBuffer, retriesLeft) {
  const options = {
    hostname: '127.0.0.1',
    port: 4000,
    path: targetPath,
    method: req.method,
    headers: {
      ...req.headers,
      host: '127.0.0.1:4000',
      'x-forwarded-host': req.headers.host || 'app-cms-alb-296550420.us-east-1.elb.amazonaws.com',
      'x-forwarded-proto': 'http',
      'x-forwarded-for': req.socket.remoteAddress || '127.0.0.1'
    }
  };

  const proxyReq = http.request(options, (backendRes) => {
    res.writeHead(backendRes.statusCode, backendRes.headers);
    backendRes.pipe(res, { end: true });
  });

  proxyReq.on('error', (err) => {
    if (err.code === 'ECONNREFUSED' && retriesLeft > 0) {
      setTimeout(() => attemptProxy(req, res, targetPath, bodyBuffer, retriesLeft - 1), 1000);
      return;
    }
    res.status(502).json({ error: 'Bad Gateway: Backend warming up or unreachable', details: err.message });
  });

  if (bodyBuffer.length > 0) {
    proxyReq.write(bodyBuffer);
  }
  proxyReq.end();
}

app.use('/health', (req, res) => forwardRequest(req, res, '/health'));
app.use('/api', (req, res) => forwardRequest(req, res, req.originalUrl));

// Serve Frontend Static Build
app.use(express.static(frontendDist));

// SPA fallback: any route returns index.html
app.use((req, res) => {
  res.sendFile(path.join(frontendDist, 'index.html'));
});

// 3. Start listeners
function startServer(port, name) {
  const server = app.listen(port, () => {
    console.log(`==> ${name} listening on port ${port}`);
  });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`[!] Port ${port} is already in use by another program.`);
    } else if (err.code === 'EACCES') {
      console.warn(`[!] Port ${port} requires Administrator permissions.`);
    } else {
      console.error(`[!] Error on port ${port}:`, err.message);
    }
  });
  return server;
}

// Listen on port 80 (standard HTTP / ALB port)
startServer(80, 'ALB HTTP Gateway');

// Listen on port 3000 as secondary
startServer(3000, 'Secondary HTTP Gateway');

setTimeout(() => {
  console.log('\n========================================================================');
  console.log(' Tech Innovations CMS ALB Emulation Gateway is ONLINE!');
  console.log('========================================================================');
  console.log(' Direct ALB URL:  http://app-cms-alb-296550420.us-east-1.elb.amazonaws.com/');
  console.log(' Local Fallback:  http://localhost/  or  http://localhost:3000/');
  console.log('');
  console.log(' Admin Login Credentials:');
  console.log('   Email:    admin@techinnovations.com');
  console.log('   Password: Admin@12345');
  console.log('========================================================================\n');
}, 1500);
