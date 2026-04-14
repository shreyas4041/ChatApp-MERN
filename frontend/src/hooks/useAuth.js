import { useSelector } from "react-redux";

const useAuth = () => {
  const authState = useSelector((state) => state.auth);
  return {
    ...authState,
    // You can add derived state or helper functions here if needed
    // For example: isAdmin: authState.user && authState.user.role === 'admin'
  };
};

export default useAuth;
