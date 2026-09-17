import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { sendSignupOtp, verifyAndSignup } from '../../apiCalls/auth';
import { useDispatch } from 'react-redux';
import { showLoader, hideLoader } from '../../redux/loaderSlice';
import toast from 'react-hot-toast';

function Signup() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [user, setUser] = useState({
    firstname: '',
    lastname: '',
    email: '',
    password: '',
    otp: ''
  });

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (!user.firstname || !user.lastname || !user.email || !user.password) {
      return toast.error('Please fill all fields');
    }

    try {
      dispatch(showLoader());
      const res = await sendSignupOtp(user.email);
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

  const handleVerifySignup = async (e) => {
    e.preventDefault();
    if (!user.otp || user.otp.length !== 6) {
      return toast.error('Please enter the 6-digit OTP');
    }

    try {
      dispatch(showLoader());
      const res = await verifyAndSignup(user);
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
          <h2>{step === 1 ? 'Create an Account' : 'Verify Email OTP'}</h2>
          <p>{step === 1 ? 'Join and chat instantly in real time' : `Enter code sent to ${user.email}`}</p>
        </div>

        {step === 1 ? (
          <form className="auth-form" onSubmit={handleSendOtp}>
            <div className="form-row">
              <div className="form-group">
                <label>First Name</label>
                <div className="input-with-icon">
                  <i className="fa fa-user"></i>
                  <input
                    type="text"
                    placeholder="First name"
                    value={user.firstname}
                    onChange={(e) => setUser({ ...user, firstname: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Last Name</label>
                <div className="input-with-icon">
                  <i className="fa fa-user"></i>
                  <input
                    type="text"
                    placeholder="Last name"
                    value={user.lastname}
                    onChange={(e) => setUser({ ...user, lastname: e.target.value })}
                    required
                  />
                </div>
              </div>
            </div>

            <div className="form-group">
              <label>Email Address</label>
              <div className="input-with-icon">
                <i className="fa fa-envelope"></i>
                <input
                  type="email"
                  placeholder="name@domain.com"
                  value={user.email}
                  onChange={(e) => setUser({ ...user, email: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>Password</label>
              <div className="input-with-icon">
                <i className="fa fa-lock"></i>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={user.password}
                  onChange={(e) => setUser({ ...user, password: e.target.value })}
                  required
                />
              </div>
            </div>

            <button type="submit" className="auth-btn">
              Get Verification OTP
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={handleVerifySignup}>
            <div className="form-group">
              <label>Verification Code</label>
              <div className="input-with-icon">
                <i className="fa fa-key"></i>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="Enter 6-digit OTP"
                  value={user.otp}
                  onChange={(e) => setUser({ ...user, otp: e.target.value })}
                  autoFocus
                  required
                />
              </div>
            </div>

            <button type="submit" className="auth-btn">
              Verify & Complete Registration
            </button>

            <button
              type="button"
              style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', fontSize: '0.85rem' }}
              onClick={() => setStep(1)}
            >
              ← Edit details / change email
            </button>
          </form>
        )}

        <div className="auth-footer">
          Already have an account? <Link to="/login">Log in</Link>
        </div>
      </div>
    </div>
  );
}

export default Signup;