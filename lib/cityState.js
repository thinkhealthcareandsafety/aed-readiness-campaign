// City → state for the calling list's state filter. Cities not listed here
// (new hotels added by hand, vague places) fall under "Other".
const CITY_STATE = {
  Agra: "Uttar Pradesh", Gorakhpur: "Uttar Pradesh", Lucknow: "Uttar Pradesh",
  Ahmedabad: "Gujarat", Surat: "Gujarat", Vadodara: "Gujarat",
  Amritsar: "Punjab",
  Belagavi: "Karnataka", Bengaluru: "Karnataka", Bangalore: "Karnataka", Coorg: "Karnataka",
  Bhopal: "Madhya Pradesh", Indore: "Madhya Pradesh",
  Bilaspur: "Chhattisgarh", Raipur: "Chhattisgarh",
  Chandigarh: "Chandigarh",
  Chennai: "Tamil Nadu", Coimbatore: "Tamil Nadu", Madurai: "Tamil Nadu", Mahabalipuram: "Tamil Nadu", Sriperumbudur: "Tamil Nadu", Tiruchirappalli: "Tamil Nadu",
  Dehradun: "Uttarakhand", Mussoorie: "Uttarakhand", "Jim Corbett": "Uttarakhand",
  Delhi: "Delhi", "New Delhi": "Delhi",
  Goa: "Goa",
  Gurugram: "Haryana", Gurgaon: "Haryana", Sohna: "Haryana",
  Hyderabad: "Telangana",
  Jaipur: "Rajasthan", Jaisalmer: "Rajasthan", Jodhpur: "Rajasthan", Pushkar: "Rajasthan", Udaipur: "Rajasthan",
  Katra: "Jammu & Kashmir", Sonmarg: "Jammu & Kashmir", Srinagar: "Jammu & Kashmir",
  Kochi: "Kerala",
  Kolkata: "West Bengal", Siliguri: "West Bengal",
  Mahabaleshwar: "Maharashtra", Mumbai: "Maharashtra", "Navi Mumbai": "Maharashtra", Nagpur: "Maharashtra", Nashik: "Maharashtra", Pune: "Maharashtra",
  Ranchi: "Jharkhand",
  Shillong: "Meghalaya",
  Visakhapatnam: "Andhra Pradesh",
  Khajuraho: "Madhya Pradesh", Bandhavgarh: "Madhya Pradesh",
  "New Chandigarh": "Punjab",
  Shimla: "Himachal Pradesh",
  Ranthambhore: "Rajasthan",
  Bhubaneswar: "Odisha",
};

export function stateOf(city) {
  return CITY_STATE[String(city || "").trim()] || "Other";
}
