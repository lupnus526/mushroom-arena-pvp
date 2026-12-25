class ButterflyJoystick {
  constructor(containerId, stickId, onInputChange) {
    this.container = document.getElementById(containerId);
    this.stick = document.getElementById(stickId);
    this.onInputChange = onInputChange;

    this.maxRadius = 32;
    this.deadzone = 0.22;
    this.isDragging = false;
    this.activePointerId = null;

    if (this.container && this.stick) {
      this.bindEvents();
    }
  }

  bindEvents() {
    this.container.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.activePointerId = e.pointerId;
      this.isDragging = true;
      this.container.setPointerCapture(e.pointerId);
      this.stick.classList.remove('returning');
      this.container.classList.add('active');
      this.updateStick(e.clientX, e.clientY);
    });

    this.container.addEventListener('pointermove', (e) => {
      if (!this.isDragging || e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      this.updateStick(e.clientX, e.clientY);
    });

    const endDrag = (e) => {
      if (!this.isDragging || e.pointerId !== this.activePointerId) return;
      if (this.container.hasPointerCapture(e.pointerId)) {
        this.container.releasePointerCapture(e.pointerId);
      }
      this.resetStick();
    };

    this.container.addEventListener('pointerup', endDrag);
    this.container.addEventListener('pointercancel', endDrag);
  }

  updateStick(clientX, clientY) {
    const rect = this.container.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const distance = Math.hypot(dx, dy);

    if (distance > this.maxRadius) {
      const angle = Math.atan2(dy, dx);
      dx = Math.cos(angle) * this.maxRadius;
      dy = Math.sin(angle) * this.maxRadius;
    }

    this.stick.style.transform = `translate(${dx}px, ${dy}px)`;

    const normX = dx / this.maxRadius;
    const normY = dy / this.maxRadius;

    if (this.onInputChange) {
      this.onInputChange({
        x: normX,
        y: normY,
        left: normX < -this.deadzone,
        right: normX > this.deadzone
      });
    }
  }

  resetStick() {
    this.isDragging = false;
    this.activePointerId = null;
    this.container.classList.remove('active');
    this.stick.classList.add('returning');
    this.stick.style.transform = 'translate(0px, 0px)';

    if (this.onInputChange) {
      this.onInputChange({
        x: 0,
        y: 0,
        left: false,
        right: false
      });
    }
  }
}
