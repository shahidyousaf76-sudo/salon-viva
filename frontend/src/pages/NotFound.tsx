import { Link } from 'react-router';
import { PageIntro } from '../components/PageIntro';
import { useTitle } from '../useTitle';

export function NotFound() {
  useTitle('Page not found');
  return (
    <>
      <PageIntro title="Page not found">This page doesn't exist or has moved.</PageIntro>
      <div className="shell pb-24">
        <Link to="/" className="btn btn-primary">
          Go to the homepage
        </Link>
      </div>
    </>
  );
}
