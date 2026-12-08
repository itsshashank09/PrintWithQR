// Reuses PrintWithQR's FloatingDotsButton DOM and its shared design-system.css.
export function PrimaryButton({ children, type = 'button', className = '', ...props }) {
  return <button type={type} className={`btn-floating-dots primary-button ${className}`} {...props}>
    <div className="points_wrapper" aria-hidden="true">
      {Array.from({ length: 10 }, (_, index) => <i className="point" key={index} />)}
    </div>
    <span className="inner">{children}</span>
  </button>;
}
