import { useRouter } from 'next/router';
import { useEffect } from 'react';
import Link from 'next/link';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import { useDispatch, useSelector } from 'react-redux';
import Spinner from 'react-bootstrap/Spinner';
import { fetchInstruments, fetchRoster } from '../../../../actions';
import StudentInstrument from '../../../../components/forms/studentInstrument';
import Layout from '../../../../components/layout';

function Instruments() {
  const userInfo = useSelector((state) => state.currentUser);
  const { items: instruments, loaded: instrumentsLoaded } = useSelector(
    (state) => state.instruments,
  );
  const sortedIntruments = instrumentsLoaded
    ? Object.values(instruments).sort((A, B) => A.name > B.name)
    : [];
  const roster = useSelector((state) => state.roster);
  const lastImport = useSelector((state) => state.enrollments.lastImport);
  const router = useRouter();
  const { slug } = router.query;
  const unmatched =
    lastImport && lastImport.courseSlug === slug ? lastImport.unmatched : [];
  const dispatch = useDispatch();
  useEffect(() => {
    if ('token' in userInfo) {
      if (!instrumentsLoaded) {
        dispatch(fetchInstruments(userInfo.token));
      }
      if (
        (!roster.loaded && slug) ||
        (roster.loaded && slug && slug !== roster.courseSlug)
      ) {
        dispatch(
          fetchRoster({ djangoToken: userInfo.token, courseSlug: slug }),
        );
      }
    }
  }, [dispatch, slug, userInfo]);
  return (
    <Layout>
      <h1>Instruments</h1>
      <p>
        Below are the default instrument assignments for the students in this
        class. You can change their defaults below, or change their instrument
        only for a specific assignment on an assignment&apos;s edit page.
      </p>
      <p>Changes made below will be automatically saved.</p>
      {unmatched.length > 0 && (
        <Alert variant="warning">
          <Alert.Heading as="h2" className="h5">
            Choose instruments for {unmatched.length}{' '}
            {unmatched.length === 1 ? 'student' : 'students'}
          </Alert.Heading>
          <p className="mb-2">
            We couldn&apos;t tell which instrument the roster meant for these
            students (for example, &ldquo;Baritone&rdquo; could be treble or
            bass clef). Please pick theirs below.
          </p>
          <ul className="mb-0">
            {unmatched.map((row) => (
              <li key={row.username}>
                {row.name || row.username} ({row.username}): &ldquo;
                {row.instrument}&rdquo;
              </li>
            ))}
          </ul>
        </Alert>
      )}
      <Form>
        {roster?.items && Object.values(roster.items).length ? (
          Object.values(roster.items)
            .filter((e) => e.role !== 'Teacher')
            .map((enrollment) => (
              <StudentInstrument
                key={enrollment.id}
                enrollment={enrollment}
                options={sortedIntruments}
                token={userInfo.token}
              />
            ))
        ) : (
          <Spinner
            as="span"
            animation="border"
            size="sm"
            role="status"
            aria-hidden="true"
            variant="primary"
          >
            <span className="visually-hidden">Loading...</span>
          </Spinner>
        )}
      </Form>
      <Link href={`/courses/${slug}/edit`}>
        <Button variant="primary">Return to Course Edit</Button>
      </Link>
    </Layout>
  );
}

export default Instruments;
