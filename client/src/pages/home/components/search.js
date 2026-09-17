function Search({ searchKey, setSearchKey }) {
  return (
    <div className="user-search-area">
      <input
        type="text"
        className="user-search-text"
        placeholder="Search users to chat..."
        value={searchKey}
        onChange={(e) => setSearchKey(e.target.value)}
      />
      {searchKey ? (
        <i
          className="fa fa-times user-search-btn"
          aria-hidden="true"
          style={{ cursor: "pointer" }}
          onClick={() => setSearchKey("")}
        ></i>
      ) : (
        <i className="fa fa-search user-search-btn" aria-hidden="true"></i>
      )}
    </div>
  );
}

export default Search;