/**
 * Auth Module — handles Login & Registration pages
 */

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');

  // ── LOGIN ──
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;
      const btn = loginForm.querySelector('.btn-submit');
      const errorEl = document.getElementById('login-error');

      btn.disabled = true;
      btn.textContent = 'Signing in...';
      if (errorEl) errorEl.textContent = '';

      try {
        await signIn(email, password);
        const profile = await getProfile();
        showToast('Login successful!', 'success');
        if (profile?.role === 'admin') {
          window.location.href = 'admin.html';
        } else {
          window.location.href = 'team-dashboard.html';
        }
      } catch (err) {
        if (errorEl) errorEl.textContent = err.message || 'Login failed';
        showToast(err.message || 'Login failed', 'warning');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Login';
      }
    });
  }

  // ── REGISTER ──
  if (registerForm) {
    const playerCountSelect = document.getElementById('player-count');
    const membersContainer = document.getElementById('members-container');

    // Dynamic player fields
    if (playerCountSelect && membersContainer) {
      playerCountSelect.addEventListener('change', () => {
        const count = parseInt(playerCountSelect.value) || 0;
        membersContainer.innerHTML = '';
        for (let i = 1; i <= count; i++) {
          const role = i === 1 ? 'Leader' : (i <= count - 2 ? 'Member' : 'Substitute');
          membersContainer.innerHTML += `
            <div class="member-group">
              <label>Player ${i} (${role})</label>
              <input type="text" name="player_${i}" placeholder="In-game Name" required>
              <input type="text" name="player_${i}_uid" placeholder="CODM UID (optional)">
            </div>`;
        }
      });
    }

    // Logo preview
    const logoInput = document.getElementById('team-logo-file');
    const logoPreview = document.getElementById('logo-preview-img');
    if (logoInput && logoPreview) {
      logoInput.addEventListener('change', () => {
        const file = logoInput.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (e) => { logoPreview.src = e.target.result; logoPreview.style.display = 'block'; };
          reader.readAsDataURL(file);
        }
      });
    }

    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('reg-email').value.trim();
      const password = document.getElementById('reg-password').value;
      const confirmPassword = document.getElementById('reg-confirm-password').value;
      const teamName = document.getElementById('reg-team-name').value.trim();
      const displayName = document.getElementById('reg-username').value.trim();
      const btn = registerForm.querySelector('.btn-submit');
      const errorEl = document.getElementById('register-error');

      if (errorEl) errorEl.textContent = '';

      // Validation
      if (password !== confirmPassword) {
        if (errorEl) errorEl.textContent = 'Passwords do not match';
        return;
      }
      if (password.length < 6) {
        if (errorEl) errorEl.textContent = 'Password must be at least 6 characters';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Registering...';

      try {
        // 1. Sign up user
        const authData = await signUp(email, password, displayName);

        // 2. Sign in immediately
        await signIn(email, password);

        // 3. Create team
        const team = await upsertTeam({
          name: teamName,
          leader_user_id: authData.user.id
        });

        // 4. Upload logo if provided
        const logoFile = logoInput?.files[0];
        if (logoFile && team) {
          const logoUrl = await uploadTeamLogo(logoFile, team.id);
          await upsertTeam({ id: team.id, logo_url: logoUrl });
        }

        // 5. Create players
        const playerCount = parseInt(playerCountSelect?.value) || 0;
        for (let i = 1; i <= playerCount; i++) {
          const nameInput = registerForm.querySelector(`[name="player_${i}"]`);
          if (nameInput && nameInput.value.trim()) {
            const role = i === 1 ? 'Leader' : (i <= playerCount - 2 ? 'Member' : 'Substitute');
            await upsertPlayer({
              team_id: team.id,
              name: nameInput.value.trim(),
              role
            });
          }
        }

        // 6. Link profile to team
        await supabase.from('profiles').update({ team_id: team.id }).eq('id', authData.user.id);

        showToast('Registration successful!', 'success');
        window.location.href = 'team-dashboard.html';
      } catch (err) {
        if (errorEl) errorEl.textContent = err.message || 'Registration failed';
        showToast(err.message || 'Registration failed', 'warning');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Register';
      }
    });
  }
});

/* ── Password strength indicator ── */
function checkPasswordStrength(password) {
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return score; // 0-5
}

document.addEventListener('DOMContentLoaded', () => {
  const pwInput = document.getElementById('reg-password');
  const strengthBar = document.getElementById('password-strength');
  if (pwInput && strengthBar) {
    pwInput.addEventListener('input', () => {
      const score = checkPasswordStrength(pwInput.value);
      const colors = ['#ff4444', '#ff8800', '#ffcc00', '#88cc00', '#00cc44'];
      const labels = ['Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];
      const pct = (score / 5) * 100;
      strengthBar.style.width = `${pct}%`;
      strengthBar.style.backgroundColor = colors[Math.max(0, score - 1)] || '#444';
      strengthBar.textContent = score > 0 ? labels[score - 1] : '';
    });
  }
});
