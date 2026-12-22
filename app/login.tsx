import { LoginScreen } from '../src/components/LoginScreen';
import { useAuth } from '../src/context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  return <LoginScreen onLogin={login} />;
}
