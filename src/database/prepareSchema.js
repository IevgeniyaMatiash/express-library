/**
 * Creates missing tables and adds missing columns, so that databases created by
 * earlier versions keep working. Existing columns and data are never changed.
 *
 * @param {import('sequelize').Sequelize} sequelize - with all models defined
 */
async function prepareSchema(sequelize) {
  await sequelize.sync();
  const queryInterface = sequelize.getQueryInterface();
  for (const model of Object.values(sequelize.models)) {
    const table = model.getTableName();
    const existing = await queryInterface.describeTable(table);
    for (const attribute of Object.values(model.getAttributes())) {
      if (!(attribute.field in existing)) {
        await queryInterface.addColumn(table, attribute.field, attribute);
      }
    }
  }
}

export default prepareSchema;
