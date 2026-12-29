import { Link } from 'react-router-dom';

export default function BrandWordmark({ asLink = true }) {
  const inner = (
    <span className="wordmark">
      <span className="wordmark__title">MARSALANE</span>
      <span className="wordmark__subtitle">BY BUKIT VISTA</span>
    </span>
  );

  if (!asLink) return inner;
  return (
    <Link to="/" aria-label="MARSALANE BY BUKIT VISTA Home">
      {inner}
    </Link>
  );
}
