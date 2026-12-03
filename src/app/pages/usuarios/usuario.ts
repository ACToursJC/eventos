export class Usuario {
  co_cia!: string;
  co_tip_maestro!: string;
  co_maestro!: string;
  co_solicitante!: string;
  de_pat_solicitante!: string;
  de_mat_solicitante!: string;
  de_nom_solicitante!: string;
  fg_vig_solicitante!: string;
  co_ide_doc!: string;
  nu_documento!: string;
  fg_grupo!: string;
  fg_key!: string;
  de_clave!: string;
  de_password!: string;
  de_email!: string;
  de_telefono!: string;
  fg_no_cia!: string;
  de_img!: string;
  
  // AGREGA ESTA LÍNEA:
  roles!: string[]; 
}