import { Container, Typography } from '@mui/material';
import { GlobalSearch } from '../components/home/GlobalSearch';

export function SearchPage() {
  return (
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 } }}>
      <Typography component="h1" variant="h4" sx={{ mb: 3 }}>Search the archive</Typography>
      <GlobalSearch standalone />
    </Container>
  );
}
