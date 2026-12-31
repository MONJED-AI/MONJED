export default function TextField({ label, icon: Icon, type = "text", ...props }) {
  return (
    <label className="block">
      <span className="block text-[13px] font-medium text-mist mb-1.5">
        {label}
      </span>
      <span className="relative flex items-center">
        {Icon && <Icon size={15} className="pointer-events-none absolute start-3 text-slate" />}
        <input
          type={type}
          className={`w-full rounded-lg border border-line bg-panel py-2.5 text-sm text-bone placeholder:text-muted focus:outline-none focus:border-amber transition-colors duration-150 ease-monjed ${
            Icon ? "ps-9 pe-3" : "px-3"
          }`}
          {...props}
        />
      </span>
    </label>
  );
}
