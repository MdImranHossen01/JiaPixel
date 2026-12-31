import ManageOrdersClient from "./ManageOrdersClient";

const ManageOrdersPage = () => {
  return (
    <div>
      <h1 className="text-lg sm:text-2xl md:text-3xl font-bold mb-6 whitespace-nowrap truncate">Manage Orders</h1>
      <ManageOrdersClient/>
    </div>
  );
};

export default ManageOrdersPage;