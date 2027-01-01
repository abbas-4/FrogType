import { useParams } from 'react-router-dom';
import ResultsView from '../components/ResultsView';
import { BackLink } from '../components/ui';
import { useProgress } from '../state/store';

export default function HistoryDetailPage() {
  const { id } = useParams();
  const test = useProgress().history.find((t) => t.id === id);
  return (
    <div>
      <BackLink to="/stats">Statistics</BackLink>
      {test ? (
        <>
          <p className="mb-4 text-sm text-sub">{new Date(test.createdAt).toLocaleString()}</p>
          <ResultsView result={test} />
        </>
      ) : (
        <p className="text-sub">Test not found.</p>
      )}
    </div>
  );
}
