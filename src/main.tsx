import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Overview } from './pages/Overview'
import { Projects } from './pages/Projects'
import { Supervisor } from './pages/Supervisor'
import { Datasets } from './pages/Datasets'
import { Training } from './pages/Training'
import { JobDetail } from './pages/JobDetail'
import { Registry } from './pages/Registry'
import { Evaluations } from './pages/Evaluations'
import { Compute } from './pages/Compute'
import { Gateway } from './pages/Gateway'
import { Integrations } from './pages/Integrations'
import { Security } from './pages/Security'
import { Settings } from './pages/Settings'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Overview />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/supervisor" element={<Supervisor />} />
          <Route path="/datasets" element={<Datasets />} />
          <Route path="/training" element={<Training />} />
          <Route path="/training/:jobId" element={<JobDetail />} />
          <Route path="/registry" element={<Registry />} />
          <Route path="/evaluations" element={<Evaluations />} />
          <Route path="/compute" element={<Compute />} />
          <Route path="/gateway" element={<Gateway />} />
          <Route path="/integrations" element={<Integrations />} />
          <Route path="/security" element={<Security />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
