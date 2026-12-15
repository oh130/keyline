import { Link as RouterLink } from 'react-router-dom';
import { Button, Card } from '@mui/material';
import SearchOffRoundedIcon from '@mui/icons-material/SearchOffRounded';
import { EmptyState } from '../components/common';

export default function NotFoundPage() {
  return (
    <Card>
      <EmptyState
        icon={<SearchOffRoundedIcon />}
        title="페이지를 찾을 수 없습니다."
        description="주소가 바뀌었거나 권한이 없는 화면일 수 있습니다."
        action={<Button variant="contained" component={RouterLink} to="/">처음으로</Button>}
      />
    </Card>
  );
}
