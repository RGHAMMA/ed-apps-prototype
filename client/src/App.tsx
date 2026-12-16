import { Route, Routes } from 'react-router-dom';
import ConnectApp from './connect/ConnectApp';
import PrototypeApp from './PrototypeApp';

export default function App() {
  return (
    <Routes>
      <Route path="/prototype/*" element={<PrototypeApp />} />
      <Route path="/*" element={<ConnectApp />} />
    </Routes>
  );
}
