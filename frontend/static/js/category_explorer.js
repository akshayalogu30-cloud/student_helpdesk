(async function () {
  const grid = document.getElementById('cats');
  const count = document.getElementById('category-count');
  if (!grid) return;

  try {
    const categories = await api('GET', '/api/categories');
    if (count) count.textContent = `${categories.length} ${categories.length === 1 ? 'category' : 'categories'}`;
    if (!categories.length) {
      grid.replaceChildren(Object.assign(document.createElement('p'), { className: 'category-empty', textContent: 'No categories are set up yet.' }));
      return;
    }

    const iconPaths = [
      'M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6z M13 8v2m0 4v2',
      'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-6h-4v6H4a1 1 0 0 1-1-1z',
      'M5 4h14v17H5z M9 9h6m-6 4h6m-6 4h3',
      'M20 13 11 22 2 13V4h9z M7 9h.01',
      'M9 18h6m-5 3h4m-5-6a7 7 0 1 1 6 0c-.7.5-1 1.1-1 2h-4c0-.9-.3-1.5-1-2z',
      'M4 6h16M4 12h16M4 18h16'
    ];
    const departmentInfo = {
      facilities: {
        department: 'Facilities and Maintenance',
        managedBy: 'Facilities support staff',
        description: 'Building repairs, classroom equipment, cleaning, and campus maintenance.'
      },
      it: {
        department: 'Information Technology Services',
        managedBy: 'IT support staff',
        description: 'Campus accounts, internet access, software, and computer or device issues.'
      },
      library: {
        department: 'Library Services',
        managedBy: 'Library staff',
        description: 'Book borrowing, library access, study spaces, and library resources.'
      },
      hostel: {
        department: 'Hostel Administration',
        managedBy: 'Hostel wardens and support staff',
        description: 'Room allocation, hostel facilities, residential support, and maintenance.'
      },
      other: {
        department: 'Student Helpdesk',
        managedBy: 'Helpdesk coordinators',
        description: 'Requests that do not fit another category; coordinators route them to the right team.'
      }
    };

    grid.replaceChildren(...categories.map((category, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'category-card';
      card.setAttribute('aria-expanded', 'false');
      const icon = document.createElement('span');
      icon.className = 'category-card-icon';
      icon.setAttribute('aria-hidden', 'true');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.8');
      svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', iconPaths[index % iconPaths.length]); svg.appendChild(path); icon.appendChild(svg);

      const name = document.createElement('span');
      name.className = 'category-card-title';
      name.textContent = category.name;
      const details = document.createElement('span');
      details.className = 'category-card-details';
      const info = departmentInfo[category.name.trim().toLowerCase()] || {
        department: `${category.name} Department`,
        managedBy: 'The relevant department support team',
        description: `Requests related to ${category.name.toLowerCase()}. Include the key details so the right team can follow up.`
      };
      [[`Department: ${info.department}`, 'department'], [`Managed by: ${info.managedBy}`, 'managed-by'], [info.description, 'description']].forEach(([text, className]) => {
        const line = document.createElement('span');
        line.className = `category-detail-${className}`;
        line.textContent = text;
        details.appendChild(line);
      });
      const action = document.createElement('span');
      action.className = 'category-card-action';
      action.textContent = 'Explore details';
      card.append(icon, name, details, action);
      card.addEventListener('click', () => {
        const isExpanded = card.getAttribute('aria-expanded') === 'true';
        card.setAttribute('aria-expanded', String(!isExpanded));
        action.textContent = isExpanded ? 'Explore details' : 'Show less';
      });
      return card;
    }));
  } catch (_) {
    if (count) count.textContent = 'Categories could not be loaded';
    grid.replaceChildren(Object.assign(document.createElement('p'), { className: 'category-empty', textContent: 'Please refresh the page to try again.' }));
  }
})();
