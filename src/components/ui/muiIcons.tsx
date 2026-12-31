import {
  Add as MuiAdd,
  AddCircleOutlined as MuiAddCircleOutline,
  Autorenew as MuiAutorenew,
  Assignment as MuiAssignment,
  ArrowBack,
  ArrowForward,
  Calculate as MuiCalculate,
  BarChart as MuiBarChart,
  CalendarMonth as MuiCalendar,
  Check as MuiCheck,
  CheckBox as MuiCheckBox,
  CheckCircle as MuiCheckCircle,
  CheckBoxOutlineBlank as MuiCheckBoxOutlineBlank,
  ChevronLeft as MuiChevronLeft,
  ChevronRight as MuiChevronRight,
  CloudDownload as MuiCloudDownload,
  CompareArrows as MuiCompareArrows,
  Close,
  DarkMode as MuiDarkMode,
  ContentCopy as MuiContentCopy,
  DataObject as MuiDataObject,
  Dashboard as MuiDashboard,
  DeleteOutlined as MuiDeleteOutlined,
  Description as MuiDescription,
  DragIndicator as MuiDragIndicator,
  Edit as MuiEdit,
  EditNote as MuiEditNote,
  EmojiEvents as MuiEmojiEvents,
  ErrorOutlined as MuiErrorOutlined,
  ExpandMore as MuiExpandMore,
  FileDownload as MuiFileDownload,
  Flag as MuiFlag,
  Flight as MuiFlight,
  FolderZip as MuiFolderZip,
  Groups as MuiGroups,
  History as MuiHistory,
  Home as MuiHome,
  Image as MuiImage,
  InfoOutlined as MuiInfoOutlined,
  KeyboardCommandKey as MuiKeyboardCommandKey,
  Layers as MuiLayers,
  LightMode as MuiLightMode,
  Link as MuiLink,
  Lock as MuiLock,
  NorthEast as MuiNorthEast,
  OpenInNew as MuiOpenInNew,
  PersonAdd as MuiPersonAdd,
  Person as MuiPerson,
  Place as MuiPlace,
  PlayArrow as MuiPlayArrow,
  Public as MuiPublic,
  Refresh as MuiRefresh,
  ReceiptLong as MuiReceiptLong,
  Replay as MuiReplay,
  Schedule as MuiSchedule,
  Search as MuiSearch,
  Settings as MuiSettings,
  Shield as MuiShield,
  VerifiedUser as MuiVerifiedUser,
  Storage as MuiStorage,
  SwapVert as MuiSwapVert,
  TableChart as MuiTableChart,
  Timer as MuiTimer,
  Upload as MuiUpload,
  WarningAmber as MuiWarningAmber,
  Visibility as MuiVisibility,
} from '@mui/icons-material';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import type { ComponentType } from 'react';

export type GlobeCricIconProps = SvgIconProps & {
  size?: number;
  strokeWidth?: SvgIconProps['strokeWidth'];
};

function adaptMuiIcon(Icon: ComponentType<SvgIconProps>) {
  return function AdaptedMuiIcon({
    size,
    strokeWidth,
    sx,
    ...props
  }: GlobeCricIconProps) {
    void strokeWidth;
    return (
      <Icon
        {...props}
        sx={{
          ...(size === undefined ? {} : { fontSize: size, width: size, height: size }),
          ...sx,
        }}
      />
    );
  };
}

export const AlertCircle = adaptMuiIcon(MuiErrorOutlined);
export const AlertTriangle = adaptMuiIcon(MuiWarningAmber);
export const ArrowDownUp = adaptMuiIcon(MuiSwapVert);
export const ArrowLeft = adaptMuiIcon(ArrowBack);
export const ArrowRight = adaptMuiIcon(ArrowForward);
export const ArrowUpRight = adaptMuiIcon(MuiNorthEast);
export const Award = adaptMuiIcon(MuiEmojiEvents);
export const ArrowLeftRight = adaptMuiIcon(MuiCompareArrows);
export const ArrowUpDown = adaptMuiIcon(MuiSwapVert);
export const BarChart3 = adaptMuiIcon(MuiBarChart);
export const Calendar = adaptMuiIcon(MuiCalendar);
export const ChartNoAxesColumn = adaptMuiIcon(MuiBarChart);
export const Check = adaptMuiIcon(MuiCheck);
export const CheckSquare = adaptMuiIcon(MuiCheckBox);
export const CheckCircle2 = adaptMuiIcon(MuiCheckCircle);
export const ChevronDown = adaptMuiIcon(MuiExpandMore);
export const ChevronLeft = adaptMuiIcon(MuiChevronLeft);
export const ChevronRight = adaptMuiIcon(MuiChevronRight);
export const Command = adaptMuiIcon(MuiKeyboardCommandKey);
export const ClipboardEdit = adaptMuiIcon(MuiEditNote);
export const ClipboardList = adaptMuiIcon(MuiAssignment);
export const CloudDownload = adaptMuiIcon(MuiCloudDownload);
export const Clock = adaptMuiIcon(MuiSchedule);
export const Clock3 = adaptMuiIcon(MuiSchedule);
export const Database = adaptMuiIcon(MuiStorage);
export const Download = adaptMuiIcon(MuiFileDownload);
export const Eye = adaptMuiIcon(MuiVisibility);
export const Edit3 = adaptMuiIcon(MuiEdit);
export const ExternalLink = adaptMuiIcon(MuiOpenInNew);
export const FileArchive = adaptMuiIcon(MuiFolderZip);
export const FileJson = adaptMuiIcon(MuiDataObject);
export const FileText = adaptMuiIcon(MuiDescription);
export const FileSpreadsheet = adaptMuiIcon(MuiTableChart);
export const Globe = adaptMuiIcon(MuiPublic);
export const History = adaptMuiIcon(MuiHistory);
export const Flag = adaptMuiIcon(MuiFlag);
export const Grip = adaptMuiIcon(MuiDragIndicator);
export const Home = adaptMuiIcon(MuiHome);
export const Image = adaptMuiIcon(MuiImage);
export const Info = adaptMuiIcon(MuiInfoOutlined);
export const Layers = adaptMuiIcon(MuiLayers);
export const LayoutDashboard = adaptMuiIcon(MuiDashboard);
export const Link2 = adaptMuiIcon(MuiLink);
export const Loader2 = adaptMuiIcon(MuiAutorenew);
export const Lock = adaptMuiIcon(MuiLock);
export const MapPin = adaptMuiIcon(MuiPlace);
export const Calculator = adaptMuiIcon(MuiCalculate);
export const Square = adaptMuiIcon(MuiCheckBoxOutlineBlank);
export const Moon = adaptMuiIcon(MuiDarkMode);
export const Plus = adaptMuiIcon(MuiAdd);
export const PlusCircle = adaptMuiIcon(MuiAddCircleOutline);
export const Plane = adaptMuiIcon(MuiFlight);
export const Play = adaptMuiIcon(MuiPlayArrow);
export const RefreshCw = adaptMuiIcon(MuiRefresh);
export const ReceiptLong = adaptMuiIcon(MuiReceiptLong);
export const RotateCcw = adaptMuiIcon(MuiReplay);
export const Search = adaptMuiIcon(MuiSearch);
export const Settings = adaptMuiIcon(MuiSettings);
export const Shield = adaptMuiIcon(MuiShield);
export const ShieldCheck = adaptMuiIcon(MuiVerifiedUser);
export const Sun = adaptMuiIcon(MuiLightMode);
export const Timer = adaptMuiIcon(MuiTimer);
export const Trash2 = adaptMuiIcon(MuiDeleteOutlined);
export const Trophy = adaptMuiIcon(MuiEmojiEvents);
export const Upload = adaptMuiIcon(MuiUpload);
export const UserPlus = adaptMuiIcon(MuiPersonAdd);
export const Users = adaptMuiIcon(MuiGroups);
export const UsersRound = adaptMuiIcon(MuiGroups);
export const X = adaptMuiIcon(Close);
export const CalendarDays = adaptMuiIcon(MuiCalendar);
export const UserRound = adaptMuiIcon(MuiPerson);
export const Copy = adaptMuiIcon(MuiContentCopy);
