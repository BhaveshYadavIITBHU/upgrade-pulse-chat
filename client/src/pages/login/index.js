import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendLoginOtp, verifyAndLogin } from '../../apiCalls/auth';
import { useDispatch } from 'react-redux';
import { showLoader, hideLoader } from '../../redux/loaderSlice';
import toast from 'react-hot-toast';

function Login() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [step, setStep] = useState(1); // Step 1: Enter Email, Step 2: Enter OTP
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');

  // 1. Request OTP for Login
  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (!email) return toast.error('Please enter your email');

    try {
      dispatch(showLoader());
      const res = await sendLoginOtp(email);
      dispatch(hideLoader());

      if (res.success) {
        toast.success(res.message);
        setStep(2);
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      dispatch(hideLoader());
      toast.error(err.message);
    }
  };

  // 2. Verify OTP and direct login
  const handleVerifyLogin = async (e) => {
    e.preventDefault();
    if (!otp || otp.length !== 6) return toast.error('Please enter the 6-digit OTP');

    try {
      dispatch(showLoader());
      const res = await verifyAndLogin({ email, otp });
      dispatch(hideLoader());

      if (res.success) {
        toast.success(res.message);
        localStorage.setItem('token', res.token);
        navigate('/');
      } else {
        toast.error(res.message);
      }
    } catch (err) {
      dispatch(hideLoader());
      toast.error(err.message);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-logo">
            <i className="fa fa-comments"></i> Pulse Chat
          </div>
          <h2>{step === 1 ? 'Welcome Back' : 'Verify Login Code'}</h2>
          <p>{step === 1 ? 'Login securely with Email OTP' : `Enter the 6-digit code sent to ${email}`}</p>
        </div>

        {step === 1 ? (
          <form className="auth-form" onSubmit={handleSendOtp}>
            <div className="form-group">
              <label>Email Address</label>
              <div className="input-with-icon">
                <i className="fa fa-envelope"></i>
                <input
                  type="email"
                  placeholder="name@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <button type="submit" className="auth-btn">
              Get Login OTP
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={handleVerifyLogin}>
            <div className="form-group">
              <label>Enter 6-Digit OTP</label>
              <div className="input-with-icon">
                <i className="fa fa-key"></i>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="6-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  autoFocus
                  required
                />
              </div>
            </div>

            <button type="submit" className="auth-btn">
              Verify & Sign In
            </button>

            <button
              type="button"
              style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', fontSize: '0.85rem' }}
              onClick={() => setStep(1)}
            >
              ← Change email
            </button>
          </form>
        )}

        <div className="auth-footer">
          Don't have an account? <Link to="/signup">Sign up</Link>
        </div>
      </div>
    </div>
  );
}

export default Login;