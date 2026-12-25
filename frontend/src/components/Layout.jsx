import Navbar from './Navbar';

export default function Layout({
  children,
  fullWidth = false,
  rightSlot = null,
  onReportsClick = null,
  lowStockItems = null,
}) {
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 py-5 px-4 sm:px-6 lg:px-8">
      <div
        className={`mx-auto space-y-6 ${
          fullWidth ? 'max-w-[1560px]' : 'max-w-[1440px]'
        }`}
      >
        <Navbar
          rightSlot={rightSlot}
          onReportsClick={onReportsClick}
          lowStockItems={lowStockItems}
        />
        <main className="space-y-6">{children}</main>
      </div>
    </div>
  );
}
